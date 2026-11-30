import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isGoogleAuthEnabled, verifySessionCookie } from '../_lib/authGuard.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (isGoogleAuthEnabled()) {
    const session = verifySessionCookie(req);
    return res.status(200).json({
      authenticated: Boolean(session),
      mode: 'google',
      email: session?.email ?? null,
    });
  }

  if (process.env.APP_ACCESS_KEY?.trim()) {
    const provided = req.headers['x-app-key'];
    const token = Array.isArray(provided) ? provided[0] : provided;
    return res.status(200).json({
      authenticated: Boolean(token && token.trim() === process.env.APP_ACCESS_KEY.trim()),
      mode: 'passcode',
    });
  }

  return res.status(200).json({
    authenticated: true,
    mode: 'none',
  });
}
