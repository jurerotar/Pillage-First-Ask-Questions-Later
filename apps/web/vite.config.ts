import { resolve } from 'node:path';
import faroRollupPlugin from '@grafana/faro-rollup-plugin';
import mdx from '@mdx-js/rollup';
import tailwindcss from '@tailwindcss/vite';
import { ReactRouterPWAPlugin } from '@vite-pwa/react-router';
import { reactIconsSprite } from 'react-icons-sprite/vite';
import { defineConfig as defineViteConfig, mergeConfig } from 'vite';
import devtoolsJson from 'vite-plugin-devtools-json';
import { defineConfig as defineVitestConfig } from 'vitest/config';
import { reactRouter } from '@react-router/dev/vite';
import repoPackageJson from '../../package.json' with { type: 'json' };
import { apiRouteTypesPlugin } from '../../plugins/vite/vite-plugin-api-route-types.ts';
import { buildMetadataPlugin } from '../../plugins/vite/vite-plugin-build-metadata.ts';
import packageJson from './package.json' with { type: 'json' };

const graphicsVersion =
  packageJson.dependencies['@pillage-first/graphics'] ?? '0.0.0';

const isInTestMode = process.env.VITEST === 'true';
const isDeployingToMaster = process.env.HEAD === 'master';
const reactRouterPlugin = reactRouter();

const manifest = {
  name: 'Pillage First! (Ask Questions Later)',
  short_name: 'Pillage First!',
  description:
    'Pillage First! (Ask Questions Later) is an open-source, single-player, strategy game inspired by Travian. Build villages, manage resources, train troops, start adventures and wage war in persistent, offline-first game worlds.',
  id: '/',
  start_url: '/game-worlds',
  display: 'standalone' as const,
  background_color: '#111111',
  theme_color: '#ffffff',
  icons: [
    {
      src: `/favicon/web-app-manifest-192x192.png?v=${graphicsVersion}`,
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable',
    },
    {
      src: `/favicon/web-app-manifest-512x512.png?v=${graphicsVersion}`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable',
    },
  ],
  scope: '/',
  categories: ['games', 'strategy', 'browser-game'],
};

// https://vitejs.dev/config/
const viteConfig = defineViteConfig({
  plugins: [
    buildMetadataPlugin(repoPackageJson.version),
    !isInTestMode && apiRouteTypesPlugin(),
    reactIconsSprite(),
    // !isInTestMode &&
    //   babel({
    //     filter: /\.tsx?$/,
    //     babelConfig: {
    //       presets: ['@babel/preset-typescript'],
    //       plugins: [['babel-plugin-react-compiler']],
    //     },
    //   }),
    !isInTestMode &&
      mdx({
        providerImportSource: '@mdx-js/react',
        development: false,
        include: /\.mdx$/u,
      }),
    !isInTestMode && devtoolsJson(),
    !isInTestMode && reactRouterPlugin,
    !isInTestMode && tailwindcss(),
    !isInTestMode &&
      ReactRouterPWAPlugin(reactRouterPlugin, {
        registerType: 'autoUpdate',
        manifest,
        // The adapter treats versioned icon URLs as literal file paths.
        includeManifestIcons: false,
        generateSW: {
          globPatterns: [
            '**/*.{js,css,wasm,data}',
            '__spa-fallback.html',
            'game-worlds/index.html',
            'game/**/*.html',
            'graphic-packs/default/**/*',
            'react-icons-sprite-*.svg',
          ],
          // Graphics URLs use ?v= for HTTP caching. Workbox tracks revisions separately.
          ignoreURLParametersMatching: [/^utm_/u, /^fbclid$/u, /^v$/u],
          // Our workers open SQLite directly through the SAH pool VFS.
          // TODO: This is fixed in SQLite v3.55.0, remove once that's released
          globIgnores: ['**/build.json', '**/sqlite3-worker1-*.js'],
          runtimeCaching: [
            {
              urlPattern: ({ request, sameOrigin, url }) =>
                sameOrigin &&
                request.mode === 'navigate' &&
                url.pathname === '/game-worlds',
              handler: 'NetworkOnly',
              options: {
                precacheFallback: { fallbackURL: '/game-worlds/index.html' },
              },
            },
            {
              urlPattern: ({ request, sameOrigin, url }) =>
                sameOrigin &&
                request.mode === 'navigate' &&
                /^\/(?:game|game-worlds)(?:\/|$)/u.test(url.pathname),
              handler: 'NetworkOnly',
              options: {
                precacheFallback: { fallbackURL: '/__spa-fallback.html' },
              },
            },
          ],
        },
      }),
    isDeployingToMaster &&
      faroRollupPlugin({
        appName: 'pillage-first',
        endpoint: process.env.FARO_SOURCEMAP_API_URL!,
        apiKey: process.env.FARO_API_KEY!,
        appId: process.env.FARO_APP_ID!,
        stackId: process.env.FARO_STACK_ID!,
        gzipContents: true,
        keepSourcemaps: false,
        verbose: false,
        recursive: true,
        outputPath: resolve(import.meta.dirname, 'build/client'),
      }),
  ],
  server: {
    open: false,
    port: 5173,
  },
  build: {
    target: 'esnext',
    cssTarget: 'safari26',
    sourcemap: true,
    rolldownOptions: {
      // There's a ton of nasty warnings about unreferenced files if this option is omitted :(
      external: [/^\/graphic-packs/u],
    },
  },
  optimizeDeps: {
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  resolve: {
    alias: {
      app: resolve(import.meta.dirname, 'app'),
      ...(!isDeployingToMaster && {
        'react-dom/client': 'react-dom/profiling',
        'scheduler/tracing': 'scheduler/tracing-profiling',
      }),
    },
  },
  worker: {
    format: 'es',
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: `
        @use "./app/styles/_globals.scss" as *;
        $graphics-version: "${graphicsVersion}";
        `,
      },
    },
  },
  define: {
    'import.meta.env.VERSION': JSON.stringify(repoPackageJson.version),
    'import.meta.env.GRAPHICS_VERSION': JSON.stringify(graphicsVersion),
    'import.meta.env.COMMIT_REF': JSON.stringify(process.env.COMMIT_REF),
    'import.meta.env.HEAD': JSON.stringify(process.env.HEAD),
    'import.meta.env.URL': JSON.stringify(process.env.URL),
    'import.meta.env.DEPLOY_URL': JSON.stringify(process.env.DEPLOY_URL),
    'import.meta.env.DEPLOY_PRIME_URL': JSON.stringify(
      process.env.DEPLOY_PRIME_URL,
    ),
  },
});

// https://vitest.dev/config/
const vitestConfig = defineVitestConfig({
  test: {
    root: './',
    watch: false,
    setupFiles: './app/tests/vitest-setup.ts',
    fsModuleCache: true,
    coverage: {
      include: ['app/**/*.{ts,tsx}'],
    },
  },
});

export default mergeConfig(viteConfig, vitestConfig);
