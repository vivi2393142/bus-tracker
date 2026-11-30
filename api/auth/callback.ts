import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  createSessionToken,
  getAllowedEmails,
  parseCookies,
  SESSION_COOKIE_NAME,
} from '../_lib/authGuard.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookies = parseCookies(req);

  if (!code || !state || cookies.oauth_state !== state) {
    return res.status(400).send('Invalid OAuth state or missing authorization code.');
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return res.status(500).send('Google OAuth is not configured on the server.');
  }

  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const host = req.headers.host;
  const redirectUri = `${proto}://${host}/api/auth/callback`;
  const isSecure = proto === 'https';

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      return res.status(401).send('Failed to exchange Google authorization code.');
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return res.status(401).send('Missing access token from Google.');
    }

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });

    if (!userRes.ok) {
      return res.status(401).send('Failed to fetch Google user profile.');
    }

    const user = (await userRes.json()) as { email?: string; email_verified?: boolean };
    const email = user.email?.toLowerCase() ?? '';
    const allowed = getAllowedEmails();

    if (!user.email_verified || !email || (allowed.length > 0 && !allowed.includes(email))) {
      res.setHeader(
        'Set-Cookie',
        `oauth_state=; Path=/; HttpOnly; Max-Age=0${isSecure ? '; Secure' : ''}`
      );
      return res
        .status(403)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          `<!doctype html><html lang="zh-Hant"><body style="font-family:sans-serif;background:#121214;color:#f2f1ef;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;"><div><h2 style="color:#c94156;">無權限存取</h2><p>帳號 <b>${email || '未知'}</b> 不在允許的白名單內。</p><a href="/api/auth/login" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#c94156;color:#fff;text-decoration:none;border-radius:8px;">切換其他 Google 帳號</a></div></body></html>`
        );
    }

    const sessionToken = createSessionToken(email);
    const maxAgeSeconds = 90 * 24 * 60 * 60;
    res.setHeader('Set-Cookie', [
      `oauth_state=; Path=/; HttpOnly; Max-Age=0${isSecure ? '; Secure' : ''}`,
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${isSecure ? '; Secure' : ''}`,
    ]);

    return res.redirect(302, '/');
  } catch {
    return res.status(500).send('Google authentication error.');
  }
}
