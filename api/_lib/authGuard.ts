import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * 若 Vercel 環境變數有設定 APP_ACCESS_KEY，則驗證請求 Header `x-app-key`。
 * 未設定 APP_ACCESS_KEY 時預設放行（方便本地開發）。
 */
export function verifyAppAccess(req: VercelRequest, res: VercelResponse): boolean {
  const expected = process.env.APP_ACCESS_KEY?.trim();
  if (!expected) return true;

  const provided = req.headers['x-app-key'];
  const token = Array.isArray(provided) ? provided[0] : provided;

  if (!token || token.trim() !== expected) {
    res.status(401).json({ ok: false, error: 'Unauthorized: invalid or missing access key' });
    return false;
  }

  return true;
}
