import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MODELS = [
  {
    id: 'eather-fast',
    name: 'Eather Fast',
    tagline: 'Ultra-low latency answers',
    description:
      'Built for instant everyday conversations, quick edits, translations, and rapid Q&A with minimal wait time.',
    capabilities: JSON.stringify(['Instant chat', 'Summarization', 'Translation', 'Quick code']),
    speedRating: 'Instant',
    features: JSON.stringify(['chat', 'search', 'documents']),
    minPlan: 'FREE',
    sortOrder: 1,
    enabled: true,
  },
  {
    id: 'eather-smart',
    name: 'Eather Smart',
    tagline: 'Balanced flagship intelligence',
    description:
      'Versatile multimodal intelligence tailored for writing, analysis, tutoring, coding, and structured multi-turn work.',
    capabilities: JSON.stringify(['Multi-turn context', 'Code & math', 'Document QA', 'Web research']),
    speedRating: 'Fast',
    features: JSON.stringify(['chat', 'vision', 'code', 'search', 'documents']),
    minPlan: 'FREE',
    sortOrder: 2,
    enabled: true,
  },
  {
    id: 'eather-pro',
    name: 'Eather Pro',
    tagline: 'High-precision complex work',
    description:
      'Designed for demanding software architecture, executive reports, deep document synthesis, and nuanced instructions.',
    capabilities: JSON.stringify(['Complex coding', 'Long-context synthesis', 'Research reports', 'Precision tone']),
    speedRating: 'Balanced',
    features: JSON.stringify(['chat', 'vision', 'code', 'search', 'documents', 'reasoning']),
    minPlan: 'PRO',
    sortOrder: 3,
    enabled: true,
  },
  {
    id: 'eather-reasoning',
    name: 'Eather Reasoning',
    tagline: 'Step-by-step analytical depth',
    description:
      'Optimized for multi-step problem solving, mathematics, formal proofs, algorithm debugging, and strategic planning.',
    capabilities: JSON.stringify(['Chain-of-thought analysis', 'Advanced math', 'Deep debugging', 'Trade-off analysis']),
    speedRating: 'Deep',
    features: JSON.stringify(['chat', 'code', 'reasoning', 'documents']),
    minPlan: 'PRO',
    sortOrder: 4,
    enabled: true,
  },
  {
    id: 'eather-creative',
    name: 'Eather Creative',
    tagline: 'Expressive writing & ideation',
    description:
      'Tuned for storytelling, marketing copy, presentation narratives, brand voice exploration, and vivid creative concepts.',
    capabilities: JSON.stringify(['Storytelling', 'Brand copy', 'Presentation outlines', 'Brainstorming']),
    speedRating: 'Fast',
    features: JSON.stringify(['chat', 'documents']),
    minPlan: 'PLUS',
    sortOrder: 5,
    enabled: true,
  },
  {
    id: 'eather-vision',
    name: 'Eather Vision',
    tagline: 'Multimodal image & screenshot analysis',
    description:
      'Reads screenshots, charts, diagrams, handwritten notes, and photographs to explain, extract, and answer visually.',
    capabilities: JSON.stringify(['Screenshot analysis', 'Chart reading', 'UI critique', 'Visual OCR']),
    speedRating: 'Fast',
    features: JSON.stringify(['chat', 'vision', 'code', 'documents']),
    minPlan: 'PLUS',
    sortOrder: 6,
    enabled: true,
  },
];

async function main() {
  for (const m of MODELS) {
    await prisma.aiModelConfig.upsert({
      where: { id: m.id },
      update: m,
      create: m,
    });
  }
  console.log(`Seeded ${MODELS.length} EATHER AI model configurations.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

