import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { HydratedRouter } from 'react-router/dom';
import type {
  SkinVariant,
  TimeOfDay,
  UIColorScheme,
} from '@pillage-first/types/models/preferences';
import { reportError } from 'app/instrumentation/report-error';
import { type AvailableLocale, i18n } from 'app/localization/i18n';
import { CookieProvider } from 'app/providers/cookie-provider';
import {
  GRAPHICS_SKIN_VARIANT_COOKIE_NAME,
  GRAPHICS_TIME_OF_DAY_COOKIE_NAME,
  getCookie,
  isStandaloneDisplayMode,
  LOCALE_COOKIE_NAME,
  setCookie,
  UI_COLOR_SCHEME_COOKIE_NAME,
} from 'app/utils/device';

const createReactRootErrorHandler =
  (errorPhase: string) =>
  (error: unknown, { componentStack }: { componentStack?: string }) => {
    let reportedError = error;

    if (
      errorPhase === 'recoverable' &&
      error instanceof Error &&
      error.cause instanceof Error
    ) {
      reportedError = error.cause;
    }

    reportError(reportedError, 'React root render error', {
      componentStack: componentStack?.trim(),
      errorPhase,
      path: location.pathname,
    });
  };

const createCookies = async () => {
  const [locale, skinVariant, colorScheme, timeOfDay] = await Promise.all([
    getCookie(LOCALE_COOKIE_NAME),
    getCookie(GRAPHICS_SKIN_VARIANT_COOKIE_NAME),
    getCookie(UI_COLOR_SCHEME_COOKIE_NAME),
    getCookie(GRAPHICS_TIME_OF_DAY_COOKIE_NAME),
  ]);

  const setters: Promise<void>[] = [];

  if (locale === null) {
    setters.push(
      setCookie(LOCALE_COOKIE_NAME, 'en-US' satisfies AvailableLocale),
    );
  }

  if (skinVariant === null) {
    setters.push(
      setCookie(
        GRAPHICS_SKIN_VARIANT_COOKIE_NAME,
        'default' satisfies SkinVariant,
      ),
    );
  }

  if (colorScheme === null) {
    setters.push(
      setCookie(UI_COLOR_SCHEME_COOKIE_NAME, 'light' satisfies UIColorScheme),
    );
  }

  if (timeOfDay === null) {
    setters.push(
      setCookie(GRAPHICS_TIME_OF_DAY_COOKIE_NAME, 'day' satisfies TimeOfDay),
    );
  }

  if (setters.length > 0) {
    await Promise.all(setters);
  }
};

if (import.meta.env.PROD) {
  const registerOfflineWorker = () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      reportError(error, 'Service worker registration failed');
    });
  };

  if (
    isStandaloneDisplayMode() ||
    // We need these checks due to Safari bugs
    ('standalone' in navigator && navigator.standalone === true)
  ) {
    registerOfflineWorker();
  } else {
    window.addEventListener('appinstalled', registerOfflineWorker, {
      once: true,
    });
  }
}

if (typeof window !== 'undefined') {
  await createCookies();
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <CookieProvider>
        <I18nextProvider i18n={i18n}>
          <HydratedRouter />
        </I18nextProvider>
      </CookieProvider>
    </StrictMode>,
    {
      onCaughtError: createReactRootErrorHandler('caught'),
      onRecoverableError: createReactRootErrorHandler('recoverable'),
      onUncaughtError: createReactRootErrorHandler('uncaught'),
    },
  );
});
