import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

const SPLASH_DURATION_MS = 1200;
const MIN_CONTENT_FADE_DURATION_MS = 180;
const BACKDROP_FADE_DURATION_MS = 180;

type SplashPhase = 'loading' | 'fading' | 'hidden';

const GameStartupReadyContext = createContext<(() => void) | null>(null);

export const GameStartupContentReady = () => {
  const onReady = use(GameStartupReadyContext);

  useLayoutEffect(() => {
    onReady?.();
  }, [onReady]);

  return null;
};

export const GameStartupSplash = ({ children }: PropsWithChildren) => {
  const [phase, setPhase] = useState<SplashPhase>('loading');
  const splashRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef<number>(0);

  const onReady = useCallback(() => {
    setPhase((current) => (current === 'loading' ? 'fading' : current));
  }, []);

  useLayoutEffect(() => {
    startedAt.current = performance.now();
  }, []);

  useLayoutEffect(() => {
    const splash = splashRef.current;
    const content = contentRef.current;
    if (phase !== 'fading' || !splash || !content) {
      return;
    }

    const elapsed = performance.now() - startedAt.current;
    const contentFadeDuration = Math.max(
      MIN_CONTENT_FADE_DURATION_MS,
      SPLASH_DURATION_MS - elapsed - BACKDROP_FADE_DURATION_MS,
    );

    const fadeOut = [{ opacity: 1 }, { opacity: 0 }];
    const contentFade = content.animate(fadeOut, {
      duration: contentFadeDuration,
      easing: 'ease-out',
      fill: 'forwards',
    });
    const backdropFade = splash.animate(fadeOut, {
      delay: contentFadeDuration,
      duration: BACKDROP_FADE_DURATION_MS,
      easing: 'ease-out',
      fill: 'forwards',
    });

    backdropFade.onfinish = () => setPhase('hidden');

    return () => {
      contentFade.cancel();
      backdropFade.cancel();
    };
  }, [phase]);

  return (
    <GameStartupReadyContext value={onReady}>
      <div inert={phase !== 'hidden'}>{children}</div>
      {phase !== 'hidden' && (
        <div
          ref={splashRef}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,var(--color-amber-50),var(--background)_58%)] px-6 dark:bg-[radial-gradient(circle_at_center,var(--color-stone-900),var(--background)_58%)]"
          aria-hidden={phase === 'fading' || undefined}
        >
          <div
            ref={contentRef}
            className="w-full max-w-md"
            role="status"
            aria-live="polite"
          >
            <div className="animate-api-provider-splash flex flex-col items-center gap-8 text-center">
              <img
                src="/pillage-first-logo-horizontal.svg"
                alt="Pillage First! logo"
                className="animate-api-provider-splash-logo h-auto w-56 max-w-full sm:w-72"
              />
              <div className="animate-api-provider-splash-logo flex w-full max-w-56 flex-col gap-3 sm:max-w-xs">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="animate-api-provider-splash-progress h-full w-1/2 rounded-full bg-linear-to-r from-yellow-500 via-amber-400 to-yellow-500" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </GameStartupReadyContext>
  );
};
