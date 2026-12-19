import { ReactRouterPWAPreset } from '@vite-pwa/react-router/preset';
import type { Config } from '@react-router/dev/config';
import {
  createSPAPagesWithPreloads,
  generateStaticFeeds,
  replaceReactIconsSpritePlaceholdersOnPreRenderedPages,
} from './scripts/react-router-build-end-hook-scripts';

const publicPagesToPrerender = [
  '/',
  '/game-worlds',
  '/game-worlds/create',
  '/game-worlds/import',
  '/design-system/icons',
  '/frequently-asked-questions',
  '/get-involved',
  '/self-hosting',
  '/latest-updates',
  '/not-found',
];

const pwaPreset = ReactRouterPWAPreset();

const reactRouterConfig: Config = {
  ssr: false,
  subResourceIntegrity: false,
  splitRouteModules: 'enforce',
  prerender: {
    concurrency: 1,
    paths: publicPagesToPrerender,
  },
  future: {
    unstable_optimizeDeps: true,
  },
  presets: [
    {
      ...pwaPreset,
      async reactRouterConfig(args) {
        const config = await pwaPreset.reactRouterConfig?.(args);
        return {
          ...config,
          // React Router runs separate buildEnd hooks concurrently.
          async buildEnd(args) {
            await createSPAPagesWithPreloads(args);
            await replaceReactIconsSpritePlaceholdersOnPreRenderedPages(args);
            await generateStaticFeeds(args);
            await config?.buildEnd?.(args);
          },
        };
      },
    },
  ],
};

export default reactRouterConfig;
