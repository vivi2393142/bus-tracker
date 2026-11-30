import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getTdxToken } from '../_lib/tdxAuth.js';

const TDX_API_BASE = 'https://tdx.transportdata.tw/api';
const ALLOWED_PREFIXES = ['basic/', 'advanced/', 'maas/'];

/**
 * GET /api/tdx/[...path]
 * 安全轉發 TDX API 請求，於伺服端附加 Bearer Token 並設定適當快取。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawPath = req.query.path;
  const pathSegments = Array.isArray(rawPath) ? rawPath : rawPath ? [rawPath] : [];
  const tdxPath = pathSegments.join('/');

  if (!tdxPath || !ALLOWED_PREFIXES.some((prefix) => tdxPath.startsWith(prefix))) {
    return res.status(400).json({ error: 'Invalid TDX API path' });
  }

  const queryParams = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'path' || value === undefined) continue;
    if (Array.isArray(value)) {
      value.forEach((v) => queryParams.append(key, v));
    } else {
      queryParams.set(key, value);
    }
  }

  const queryString = queryParams.toString();
  const targetUrl = `${TDX_API_BASE}/${tdxPath}${queryString ? `?${queryString}` : ''}`;

  try {
    const { accessToken } = await getTdxToken();
    const upstream = await fetch(targetUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    const contentType = upstream.headers.get('content-type') ?? 'application/json';
    const bodyText = await upstream.text();

    // 動態預估到站與 YouBike 即時資料設 10 秒 Edge 快取；靜態路線資料設 1 小時快取
    const isRealtime =
      tdxPath.includes('EstimatedTimeOfArrival') ||
      tdxPath.includes('RealTime') ||
      tdxPath.includes('Availability');
    res.setHeader(
      'Cache-Control',
      isRealtime ? 's-maxage=10, stale-while-revalidate=5' : 's-maxage=3600, stale-while-revalidate=600'
    );
    res.setHeader('Content-Type', contentType);
    return res.status(upstream.status).send(bodyText);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'TDX proxy request failed';
    return res.status(502).json({ error: message });
  }
}
