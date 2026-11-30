const TDX_AUTH_URL =
  'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: TokenCache | null = null;
let inflightRequest: Promise<TokenCache> | null = null;

/**
 * 取得並快取 TDX OAuth 2.0 Access Token（效期 24 小時，預留 60 秒緩衝）。
 * 使用 inflightRequest 避免冷啟動併發請求重複打 /token 端點。
 */
export async function getTdxToken(): Promise<TokenCache> {
  const now = Date.now();
  if (cachedToken && now < cachedToken.expiresAtMs - 60_000) {
    return cachedToken;
  }

  if (inflightRequest) {
    return inflightRequest;
  }

  const clientId = process.env.TDX_CLIENT_ID;
  const clientSecret = process.env.TDX_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing TDX_CLIENT_ID or TDX_CLIENT_SECRET environment variables');
  }

  inflightRequest = (async () => {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });

    const response = await fetch(TDX_AUTH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`TDX auth failed (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };

    cachedToken = {
      accessToken: data.access_token,
      expiresAtMs: Date.now() + data.expires_in * 1000,
    };
    return cachedToken;
  })();

  try {
    return await inflightRequest;
  } finally {
    inflightRequest = null;
  }
}
