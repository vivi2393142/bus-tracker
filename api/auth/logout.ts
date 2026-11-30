import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SESSION_COOKIE_NAME } from '../_lib/authGuard.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const isSecure = proto === 'https';

  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecure ? '; Secure' : ''}`
  );
  return res.status(200).json({ ok: true });
}
