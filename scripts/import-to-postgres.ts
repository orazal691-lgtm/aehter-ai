/**
 * Non-destructive, idempotent data import script: SQLite export JSON -> Supabase PostgreSQL.
 *
 * Usage (once DATABASE_URL and DIRECT_URL in .env point to Supabase PostgreSQL):
 *   npm run db:migrate        # apply prisma/migrations/0_init/migration.sql
 *   npm run db:import-postgres
 *
 * Safety guarantees:
 * - Refuses to run unless DATABASE_URL starts with postgres:// or postgresql://
 * - Uses skipDuplicates: true so re-running never destroys or duplicates records
 * - Never prints credentials, password hashes, tokens, or row payloads
 */
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DATE_FIELDS = new Set([
  'emailVerifiedAt',
  'createdAt',
  'updatedAt',
  'expiresAt',
  'revokedAt',
  'lastSeenAt',
  'resendAvailableAt',
  'consumedAt',
  'joinedAt',
  'respondedAt',
  'currentPeriodStart',
  'currentPeriodEnd',
  'editedAt',
]);

// Strict foreign-key dependency order
const IMPORT_ORDER = [
  'aiModelConfig',
  'user',
  'userProfile',
  'oAuthAccount',
  'session',
  'otpCode',
  'subscription',
  'payment',
  'team',
  'workspace',
  'teamMember',
  'invitation',
  'customAssistant',
  'conversation',
  'message',
  'guestSession',
  'guestConversation',
  'uploadedFile',
  'generatedImage',
  'generatedVideo',
  'presentation',
  'document',
  'researchNote',
  'learningItem',
  'notification',
  'usageRecord',
] as const;

type ExportPayload = Record<string, Array<Record<string, unknown>>>;

function hydrateRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (DATE_FIELDS.has(key) && typeof value === 'string') {
      const parsed = new Date(value);
      out[key] = Number.isNaN(parsed.getTime()) ? null : parsed;
    } else {
      out[key] = value;
    }
  }

  // Backfill conversationCount on legacy SQLite GuestSession rows
  if (table === 'guestSession' && out.conversationCount === undefined) {
    const messageCount = typeof out.messageCount === 'number' ? out.messageCount : 0;
    out.conversationCount = messageCount > 0 ? 1 : 0;
  }

  return out;
}

async function main() {
  const dbUrl = process.env.DATABASE_URL?.trim() || '';
  if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
    console.error(
      'ABORTED: DATABASE_URL does not point to PostgreSQL (expected postgres:// or postgresql://).\n' +
        'Update DATABASE_URL and DIRECT_URL in .env to your Supabase PostgreSQL connection strings first.'
    );
    process.exit(1);
  }

  const exportPath = path.resolve(
    process.cwd(),
    process.argv[2] || 'prisma/backups/sqlite-export.json'
  );
  if (!fs.existsSync(exportPath)) {
    console.error(`ABORTED: Backup export file not found at ${exportPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(exportPath, 'utf8');
  const parsed = JSON.parse(raw) as ExportPayload;
  const prisma = new PrismaClient();

  try {
    console.log(`Starting idempotent PostgreSQL import from ${path.basename(exportPath)}...`);
    let totalInserted = 0;

    for (const table of IMPORT_ORDER) {
      const rows = parsed[table];
      if (!Array.isArray(rows) || rows.length === 0) {
        continue;
      }

      const hydrated = rows.map((row) => hydrateRow(table, row));
      // Dynamic delegate access across the allowlisted IMPORT_ORDER
      const delegate = (prisma as unknown as Record<string, { createMany: (args: { data: unknown[]; skipDuplicates: boolean }) => Promise<{ count: number }> }>)[table];
      if (!delegate?.createMany) {
        console.warn(`  [skip] ${table}: delegate not available`);
        continue;
      }

      const result = await delegate.createMany({
        data: hydrated,
        skipDuplicates: true,
      });

      totalInserted += result.count;
      console.log(
        `  [ok] ${table}: inserted ${result.count} / ${rows.length} (duplicates skipped: ${rows.length - result.count})`
      );
    }

    console.log(`\nImport complete. Total new rows inserted: ${totalInserted}.`);
    console.log('Verify record counts in Supabase Table Editor before removing any local SQLite backups.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('PostgreSQL import failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
