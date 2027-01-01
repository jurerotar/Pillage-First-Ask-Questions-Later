import { faro } from '@grafana/faro-web-sdk';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { memo, Suspense, use, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Links,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunction,
} from 'react-router';
import type { ToasterProps } from 'sonner';
import type { Route } from '@react-router/types/app/(game)/+types/layout';
import { GameStartupSplash } from 'app/(game)/components/game-startup-splash';
import { Notifier } from 'app/(game)/components/notifier';
import { serverExistAndLockMiddleware } from 'app/(game)/middleware/server-already-open-middleware';
import { ApiProvider } from 'app/(game)/providers/api/api-provider';
import { HeadLinks } from 'app/components/head-links';
import { ThemedDocument } from 'app/components/themed-document';
import { Toaster } from 'app/components/ui/toaster';
import { useMediaQuery } from 'app/hooks/use-media-query';
import { pushGameWorldOpened } from 'app/instrumentation/product-events';
import { i18n, isAvailableLocale } from 'app/localization/i18n';
import { loadAppTranslations } from 'app/localization/loaders/app';
import { CookieContext } from 'app/providers/cookie-context';
import { CookieProvider } from 'app/providers/cookie-provider';
import { getCookie, LOCALE_COOKIE_NAME } from 'app/utils/device';
import { getGameWorldListing } from 'app/utils/game-world-listing';

export { ErrorBoundary } from 'app/(game)/error-boundary';

const addGameWorldAttributesToFaro = (serverSlug: string): void => {
  const gameWorld = getGameWorldListing().find(({ slug }) => {
    return slug === serverSlug;
  });

  if (!gameWorld) {
    return;
  }

  pushGameWorldOpened(gameWorld);

  const { lastOpenedAt: _lastOpenedAt, ...gameWorldAttributes } = gameWorld;
  const session = faro.api.getSession();

  faro.api.setSession({
    ...session,
    attributes: {
      ...session?.attributes,
      gameWorld: JSON.stringify(gameWorldAttributes),
    },
  });
};

export const clientLoader = async ({ params }: Route.ClientLoaderArgs) => {
  const { serverSlug } = params;

  const localeCookie = await getCookie(LOCALE_COOKIE_NAME);
  const locale = isAvailableLocale(localeCookie) ? localeCookie : 'en-US';

  await loadAppTranslations(locale);
  await i18n.changeLanguage(locale);
  addGameWorldAttributesToFaro(serverSlug);

  return {
    serverSlug,
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = () => {
  return false;
};

export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  serverExistAndLockMiddleware,
];

const LayoutContent = memo<Route.ComponentProps>(
  ({ params }) => {
    const { serverSlug } = params;

    const { i18n } = useTranslation();
    const { skinVariant, timeOfDay } = use(CookieContext);
    const isWiderThanLg = useMediaQuery('(min-width: 1024px)');

    const [queryClient] = useState<QueryClient>(() => {
      return new QueryClient({
        defaultOptions: {
          queries: {
            gcTime: Number.POSITIVE_INFINITY,
            networkMode: 'always',
            retry: false,
          },
          mutations: {
            networkMode: 'always',
            retry: false,
          },
        },
      });
    });

    const toasterPosition: ToasterProps['position'] = isWiderThanLg
      ? 'bottom-right'
      : 'top-right';

    return (
      <ThemedDocument
        lang={i18n.language}
        className={clsx(
          `skin-variant-${skinVariant}`,
          `time-of-day-${timeOfDay}`,
        )}
        head={
          <>
            <HeadLinks />
            <Links />
          </>
        }
        bodyClassName="bg-background text-foreground transition-colors"
      >
        <QueryClientProvider client={queryClient}>
          <GameStartupSplash key={serverSlug}>
            <Suspense fallback={null}>
              <ApiProvider serverSlug={serverSlug}>
                <Outlet />
                <Notifier serverSlug={serverSlug} />
              </ApiProvider>
            </Suspense>
          </GameStartupSplash>
          <Toaster
            position={toasterPosition}
            closeButton
          />
        </QueryClientProvider>
        <ScrollRestoration />
        <Scripts />
      </ThemedDocument>
    );
  },
  (prev, next) => {
    return prev.params.serverSlug === next.params.serverSlug;
  },
);

const Layout = (props: Route.ComponentProps) => {
  return (
    <CookieProvider>
      <LayoutContent {...props} />
    </CookieProvider>
  );
};

export default Layout;
