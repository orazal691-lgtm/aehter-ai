import { SignJWT, jwtVerify } from 'jose';
import { getAppUrl } from './utils';

function getStateSecret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error('SESSION_SECRET environment variable must be set (min 16 characters).');
  }
  return new TextEncoder().encode(s);
}

/**
 * Safely derives the request origin for OAuth redirect_uri so localhost,
 * 127.0.0.1, preview URLs, and production domains never mismatch cookies.
 */
export function getRequestOrigin(req: Request): string {
  const configured = getAppUrl();
  try {
    const reqUrl = new URL(req.url);
    const proto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || reqUrl.protocol.replace(':', '');
    const host = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || req.headers.get('host') || reqUrl.host;
    if (!host) return configured;

    const candidate = `${proto}://${host}`.replace(/\/$/, '');
    const parsedHost = host.split(':')[0].toLowerCase();
    const configuredHost = new URL(configured).hostname.toLowerCase();

    // Allow configured host, localhost/127.0.0.1 for local development, or matching HTTPS domain
    if (
      parsedHost === configuredHost ||
      parsedHost === 'localhost' ||
      parsedHost === '127.0.0.1'
    ) {
      return candidate;
    }
    return configured;
  } catch {
    return configured;
  }
}

export async function createOAuthState(
  provider: 'google' | 'apple',
  origin?: string
): Promise<string> {
  return new SignJWT({ provider, origin: origin || getAppUrl() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(getStateSecret());
}

export async function verifyOAuthState(
  token: string,
  expectedProvider: 'google' | 'apple'
): Promise<{ valid: boolean; origin: string }> {
  try {
    const { payload } = await jwtVerify(token, getStateSecret());
    if (payload.provider !== expectedProvider) {
      return { valid: false, origin: getAppUrl() };
    }
    const origin =
      typeof payload.origin === 'string' && /^https?:\/\//.test(payload.origin)
        ? payload.origin.replace(/\/$/, '')
        : getAppUrl();
    return { valid: true, origin };
  } catch {
    return { valid: false, origin: getAppUrl() };
  }
}

/**
 * Builds the standard Google OAuth 2.0 authorization URL.
 * Intentionally omits any `hd` (hosted domain) or single-account hint so
 * ANY eligible Google account can sign in via the account chooser.
 */
export function buildGoogleAuthUrl(state: string, origin: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const redirectUri = `${origin}/api/auth/oauth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
    access_type: 'online',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function describeGoogleOAuthError(errorCode: string, description?: string | null): string {
  const code = errorCode.toLowerCase();
  if (code === 'access_denied') {
    return 'Google sign-in was canceled or blocked. If you see "access blocked" on Google, make sure the Google Cloud OAuth consent screen is set to External and published (In production) — Testing mode only allows listed test Gmail accounts.';
  }
  if (code === 'redirect_uri_mismatch') {
    return 'Google OAuth redirect URI mismatch. Add your exact callback URL (for example http://localhost:3000/api/auth/oauth/google/callback) to Authorized redirect URIs in Google Cloud Console.';
  }
  if (code === 'invalid_client') {
    return 'Invalid Google OAuth credentials. Double-check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your server .env file.';
  }
  if (code === 'org_internal') {
    return 'This Google OAuth app is currently restricted to Internal workspace users. Change User Type to External in Google Cloud Console so personal and eligible Google accounts can sign in.';
  }
  return description || `Google sign-in failed (${errorCode}). Please try again.`;
}

export function buildAppleAuthUrl(state: string, origin?: string): string {
  const clientId = process.env.APPLE_CLIENT_ID!.trim();
  const redirectUri = `${origin || getAppUrl()}/api/auth/oauth/apple/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
  });
  return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
}

export async function createAppleClientSecret(): Promise<string> {
  const privateKeyPem = (process.env.APPLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const { importPKCS8 } = await import('jose');
  const key = await importPKCS8(privateKeyPem, 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: process.env.APPLE_KEY_ID })
    .setIssuer(process.env.APPLE_TEAM_ID!)
    .setAudience('https://appleid.apple.com')
    .setSubject(process.env.APPLE_CLIENT_ID!)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
}
