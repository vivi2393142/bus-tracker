import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveGoogleMapsUrl } from './_lib/gmapResolver.js';
import { verifyAppAccess } from './_lib/authGuard.js';

/**
 * GET /api/resolve-gmap?url=<google-maps-url>
 * 跟隨 Google Maps 分享短網址轉址並免費解析經緯度座標。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!verifyAppAccess(req, res)) return;

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing url query parameter' });
  }

  try {
    const location = await resolveGoogleMapsUrl(rawUrl);
    return res.status(200).json({ ok: true, ...location });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to resolve Google Maps URL';
    const status = message.includes('Only Google Maps') ? 400 : 422;
    return res.status(status).json({ ok: false, error: message });
  }
}
