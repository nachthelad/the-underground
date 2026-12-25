import { resolve } from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function playRouteRewritePlugin(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    req.url = req.url?.replace(/^\/play\/?(?=\?|$)/, '/play.html');
    next();
  };

  return {
    name: 'play-route-rewrite',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/' && ['2', '3', '4', '5'].includes(url.searchParams.get('stage') ?? '')) {
          req.url = '/play.html' + url.search;
        }
        next();
      });
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
    transformIndexHtml(_html, ctx) {
      if (ctx.path !== '/play.html') return;
      // The preload scanner resolves module URLs before scripts run. The SW
      // also uses location.href, so normalize /play/ before the game boots.
      return [
        { tag: 'base', attrs: { href: '/' }, injectTo: 'head-prepend' },
        {
          tag: 'script',
          children: "if (location.pathname === '/play/') history.replaceState(null, '', '/play' + location.search + location.hash)",
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  base: './',
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  plugins: [
    playRouteRewritePlugin(),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'autoUpdate',
      injectRegister: false,
      includeManifestIcons: false,
      manifestFilename: 'manifest.webmanifest',
      manifest: {
        id: './play.html',
        name: 'The Underground',
        short_name: 'The Underground',
        description: '16-bit arcade run-and-gun action game',
        lang: 'es',
        dir: 'ltr',
        categories: ['games', 'action', 'arcade'],
        prefer_related_applications: false,
        start_url: './play.html',
        scope: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        theme_color: '#090b10',
        background_color: '#090b10',
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-192-maskable.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globIgnores: ['site/**', 'index.html'],
        globPatterns: [
          '**/*.{js,css,html,ico,png,jpg,jpeg,webp,svg,ogg,mp3,wav}',
        ],
        dontCacheBustURLsMatching: /^assets\/(?:main|play|index)-[a-zA-Z0-9_-]+\.(js|css)$/,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'play.html',
        navigateFallbackAllowlist: [/^\/play(?:\/|\.html)?(?:\?.*)?$/],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        play: resolve(__dirname, 'play.html'),
      },
    },
  },
});
