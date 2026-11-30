import type { VercelRequest, VercelResponse } from '@vercel/node';

const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'maps.google.com',
  'google.com',
]);

interface ParsedLocation {
  lat: number;
  lng: number;
  name: string | null;
  resolvedUrl: string;
}

/**
 * 從展開後的 Google Maps 網址萃取出經緯度與地點名稱。
 */
function extractLocationFromUrl(resolvedUrl: string): ParsedLocation | null {
  let name: string | null = null;
  const placeMatch = resolvedUrl.match(/\/maps\/place\/([^/@?]+)/);
  if (placeMatch?.[1]) {
    try {
      name = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    } catch {
      name = placeMatch[1];
    }
  }

  // 優先使用精準的實體標記座標 (!3dLAT!4dLNG)，其次才是視口中心 (@LAT,LNG) 或 q=LAT,LNG
  const exactPinMatch = resolvedUrl.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (exactPinMatch) {
    return {
      lat: Number(exactPinMatch[1]),
      lng: Number(exactPinMatch[2]),
      name,
      resolvedUrl,
    };
  }

  const atMatch = resolvedUrl.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return {
      lat: Number(atMatch[1]),
      lng: Number(atMatch[2]),
      name,
      resolvedUrl,
    };
  }

  const qMatch = resolvedUrl.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    return {
      lat: Number(qMatch[1]),
      lng: Number(qMatch[2]),
      name,
      resolvedUrl,
    };
  }

  return null;
}

/**
 * GET /api/resolve-gmap?url=<google-maps-url>
 * 跟隨 Google Maps 分享短網址轉址並免費解析經緯度座標。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing url query parameter' });
  }

  let parsedInput: URL;
  try {
    parsedInput = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  if (!ALLOWED_HOSTS.has(parsedInput.hostname)) {
    return res.status(400).json({ error: 'Only Google Maps URLs are allowed' });
  }

  try {
    const directResult = extractLocationFromUrl(rawUrl);
    if (directResult) {
      return res.status(200).json({ ok: true, ...directResult });
    }

    const response = await fetch(rawUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
    });

    const resolvedUrl = response.url || rawUrl;
    const location = extractLocationFromUrl(resolvedUrl);

    if (!location) {
      return res.status(422).json({
        ok: false,
        error: 'Could not extract coordinates from resolved URL',
        resolvedUrl,
      });
    }

    return res.status(200).json({ ok: true, ...location });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to resolve Google Maps URL';
    return res.status(502).json({ ok: false, error: message });
  }
}
