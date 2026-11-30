import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getTdxToken } from './_lib/tdxAuth.js';
import { verifyAppAccess } from './_lib/authGuard.js';

/**
 * GET /api/tdx-token
 * 健康檢查端點：驗證 TDX 金鑰與 Token 快取狀態（不回傳敏感憑證）。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!verifyAppAccess(req, res)) return;

  try {
    const token = await getTdxToken();
    const expiresInSeconds = Math.max(0, Math.floor((token.expiresAtMs - Date.now()) / 1000));
    return res.status(200).json({
      ok: true,
      expiresInSeconds,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ ok: false, error: message });
  }
}
