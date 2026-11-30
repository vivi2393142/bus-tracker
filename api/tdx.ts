import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getTdxToken } from './_lib/tdxAuth.js';
import { verifyAppAccess } from './_lib/authGuard.js';

const TDX_API_BASE = 'https://tdx.transportdata.tw/api';
const ALLOWED_PREFIXES = ['basic/', 'advanced/', 'maas/'];

interface CachedResponse {
  status: number;
  contentType: string;
  body: string;
  expiresAtMs: number;
}

const responseCache = new Map<string, CachedResponse>();

/**
 * GET /api/tdx?path=<tdx-path>&...
 * (搭配 vercel.json rewrite 將 /api/tdx/:path* 轉發至此處)
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!verifyAppAccess(req, res)) return;

  const rawPath = req.query.path;
  const tdxPath = (Array.isArray(rawPath) ? rawPath.join('/') : rawPath ?? '').replace(
    /^\/+/,
    ''
  );

  if (!tdxPath || !ALLOWED_PREFIXES.some((prefix) => tdxPath.startsWith(prefix))) {
    return res.status(400).json({ error: 'Invalid TDX API path', receivedPath: tdxPath });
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

  const isRealtime =
    tdxPath.includes('EstimatedTimeOfArrival') ||
    tdxPath.includes('RealTime') ||
    tdxPath.includes('Availability');
  const ttlMs = isRealtime ? 10_000 : 3_600_000;

  // 1. 檢查伺服端記憶體快取，避免短時間重複打 TDX 觸發 429
  const cached = responseCache.get(targetUrl);
  if (cached && Date.now() < cached.expiresAtMs) {
    res.setHeader(
      'Cache-Control',
      isRealtime
        ? 's-maxage=10, stale-while-revalidate=5'
        : 's-maxage=3600, stale-while-revalidate=600'
    );
    res.setHeader('Content-Type', cached.contentType);
    return res.status(cached.status).send(cached.body);
  }

  try {
    const { accessToken } = await getTdxToken();
    let upstream = await fetch(targetUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (upstream.status === 429) {
      await new Promise((r) => setTimeout(r, 1200));
      upstream = await fetch(targetUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
    }

    const contentType = upstream.headers.get('content-type') ?? 'application/json';
    const bodyText = await upstream.text();

    if (upstream.ok) {
      if (responseCache.size > 200) {
        responseCache.clear();
      }
      responseCache.set(targetUrl, {
        status: upstream.status,
        contentType,
        body: bodyText,
        expiresAtMs: Date.now() + ttlMs,
      });
    }

    res.setHeader(
      'Cache-Control',
      isRealtime
        ? 's-maxage=10, stale-while-revalidate=5'
        : 's-maxage=3600, stale-while-revalidate=600'
    );
    res.setHeader('Content-Type', contentType);
    return res.status(upstream.status).send(bodyText);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'TDX proxy request failed';
    return res.status(502).json({ error: message });
  }
}
