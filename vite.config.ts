import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { getTdxToken } from './api/_lib/tdxAuth';
import { resolveGoogleMapsUrl } from './api/_lib/gmapResolver';

/**
 * 開發環境專用 API 代理中介層，讓 `npm run dev` 可直接呼叫 `/api/*` 而不需額外啟動 vercel dev。
 */
function localApiDevPlugin(): Plugin {
  return {
    name: 'local-api-dev-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }

        const urlObj = new URL(req.url, 'http://localhost');
        const pathname = urlObj.pathname;

        const sendJson = (status: number, data: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
        };

        try {
          if (pathname === '/api/auth/me') {
            return sendJson(200, { authenticated: true, mode: 'none' });
          }

          if (pathname === '/api/tdx-token') {
            const token = await getTdxToken();
            const expiresInSeconds = Math.max(
              0,
              Math.floor((token.expiresAtMs - Date.now()) / 1000)
            );
            return sendJson(200, { ok: true, expiresInSeconds });
          }

          if (pathname === '/api/resolve-gmap') {
            const rawUrl = urlObj.searchParams.get('url') ?? '';
            if (!rawUrl) return sendJson(400, { ok: false, error: 'Missing url parameter' });
            const location = await resolveGoogleMapsUrl(rawUrl);
            return sendJson(200, { ok: true, ...location });
          }

          if (pathname.startsWith('/api/tdx/')) {
            const tdxPath = pathname.replace(/^\/api\/tdx\//, '');
            const allowed = ['basic/', 'advanced/', 'maas/'];
            if (!allowed.some((p) => tdxPath.startsWith(p))) {
              return sendJson(400, { error: 'Invalid TDX API path' });
            }
            const { accessToken } = await getTdxToken();
            const targetUrl = `https://tdx.transportdata.tw/api/${tdxPath}${urlObj.search}`;
            const upstream = await fetch(targetUrl, {
              headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json',
              },
            });
            res.statusCode = upstream.status;
            res.setHeader(
              'Content-Type',
              upstream.headers.get('content-type') ?? 'application/json'
            );
            res.end(await upstream.text());
            return;
          }

          return next();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Dev proxy error';
          return sendJson(500, { error: message });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.TDX_CLIENT_ID) process.env.TDX_CLIENT_ID = env.TDX_CLIENT_ID;
  if (env.TDX_CLIENT_SECRET) process.env.TDX_CLIENT_SECRET = env.TDX_CLIENT_SECRET;

  const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7);

  return {
    define: {
      __APP_VERSION__: JSON.stringify(commitSha),
    },
    plugins: [
      react(),
      tailwindcss(),
      localApiDevPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'],
        manifest: {
          name: '公車動態 · Bus Tracker',
          short_name: '公車動態',
          description: '專為 iPhone 設計的台灣極簡公車查詢 PWA',
          theme_color: '#121214',
          background_color: '#121214',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: '/icons/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
  };
});
