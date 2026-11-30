import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export const SESSION_COOKIE_NAME = 'bus_session';
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 天

export function getAllowedEmails(): string[] {
  const raw = process.env.ALLOWED_EMAILS ?? '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isGoogleAuthEnabled(): boolean {
  return (
    getAllowedEmails().length > 0 &&
    Boolean(process.env.GOOGLE_CLIENT_ID) &&
    Boolean(process.env.GOOGLE_CLIENT_SECRET)
  );
}

function getSigningSecret(): string {
  const explicit = process.env.AUTH_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  return `${process.env.GOOGLE_CLIENT_SECRET ?? ''}:${process.env.TDX_CLIENT_SECRET ?? 'dev'}`;
}

function signPayload(data: string): string {
  return crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
}

export function createSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function parseCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function verifySessionCookie(req: VercelRequest): { email: string } | null {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = signPayload(payload);
  const sigBuf = new Uint8Array(Buffer.from(sig));
  const expectedBuf = new Uint8Array(Buffer.from(expectedSig));
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || !parsed.exp || Date.now() > parsed.exp) return null;
    const allowed = getAllowedEmails();
    if (allowed.length > 0 && !allowed.includes(parsed.email.toLowerCase())) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

/**
 * 統一存取驗證：
 * 1. 若有設定 Google OAuth + ALLOWED_EMAILS，驗證加密 Session Cookie。
 * 2. 若有設定 APP_ACCESS_KEY，驗證 Header `x-app-key`。
 * 3. 兩者皆未設定時（如本地開發）預設放行。
 */
export function verifyAppAccess(req: VercelRequest, res: VercelResponse): boolean {
  const googleEnabled = isGoogleAuthEnabled();
  const accessKey = process.env.APP_ACCESS_KEY?.trim();

  if (!googleEnabled && !accessKey) {
    return true;
  }

  if (googleEnabled && verifySessionCookie(req)) {
    return true;
  }

  if (accessKey) {
    const provided = req.headers['x-app-key'];
    const token = Array.isArray(provided) ? provided[0] : provided;
    if (token && token.trim() === accessKey) {
      return true;
    }
  }

  res.status(401).json({
    ok: false,
    error: 'Unauthorized',
    authMode: googleEnabled ? 'google' : 'passcode',
  });
  return false;
}
