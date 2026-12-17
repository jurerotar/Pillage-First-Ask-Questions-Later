import { useEffect, useState } from 'react';

const viewName = (path: string) =>
  path.match(/\/(resources|village|map)\/?$/u)?.[1];
const ms = (duration: number) => `${Math.round(duration)} ms`;

// Temporary on-device diagnostics for Safari without remote Web Inspector.
export const TransitionDebug = () => {
  const [result, setResult] = useState('Waiting for navigation');
  const supported =
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function';

  useEffect(() => {
    if (!supported) {
      return;
    }

    const original = document.startViewTransition;
    let route: string | undefined;
    let clickedAt = 0;
    let sequence = 0;
    let frame = 0;
    const onClick = (event: MouseEvent) => {
      const link =
        event.target instanceof Element ? event.target.closest('a') : null;
      const from = viewName(location.pathname);
      const to = link && viewName(link.pathname);
      route = undefined;
      if (from && to && from !== to) {
        sequence++;
        clickedAt = performance.now();
        route = `${from} → ${to}`;
        setResult(`${route} · Waiting for zoom`);
      }
    };

    const track = (
      transition: Pick<ViewTransition, 'ready' | 'finished'>,
      start: number,
      native: boolean,
    ) => {
      const id = ++sequence;
      const click = route ? clickedAt : undefined;
      const label = route ?? viewName(location.pathname) ?? 'Navigation';
      route = undefined;
      const report = (message: string) => {
        if (sequence === id) {
          setResult(`${label} · ${message}`);
        }
      };
      let ready = 0;
      let frames = 0;
      let lastFrame = 0;
      let longestGap = 0;
      let zoom = '';
      const countFrame = () => {
        if (sequence === id) {
          const now = performance.now();
          longestGap = Math.max(longestGap, now - lastFrame);
          lastFrame = now;
          frames++;
          frame = requestAnimationFrame(countFrame);
        }
      };
      transition.ready.then(
        () => {
          if (id !== sequence) {
            return;
          }
          ready = performance.now();
          lastFrame = ready;
          const hasZoom = document
            .getAnimations()
            .some(
              (animation) =>
                'animationName' in animation &&
                String(animation.animationName).includes('zoom-in'),
            );
          zoom = native
            ? hasZoom
              ? 'Zoom detected'
              : 'No zoom detected'
            : 'CSS zoom';
          report(`Ready in ${ms(ready - start)} · ${zoom}`);
          frame = requestAnimationFrame(countFrame);
        },
        (error) =>
          report(
            `Skipped after ${ms(performance.now() - start)} · ${String(error)}`,
          ),
      );

      transition.finished.then(
        () => {
          if (id !== sequence || !ready) {
            return;
          }
          cancelAnimationFrame(frame);
          const end = performance.now();
          longestGap = Math.max(longestGap, end - lastFrame);
          const duration = end - ready;
          const delay =
            click === undefined ? '' : `Tap to ready ${ms(ready - click)} · `;
          const fps = Math.round((frames * 1000) / Math.max(1, duration));
          report(
            `Finished · ${zoom}\n${native ? `Ready in ${ms(ready - start)} · ` : ''}Animation ${ms(duration)}\n${frames} frames · ~${fps} fps\n${delay}Max gap ${ms(longestGap)}`,
          );
        },
        (error) => {
          if (sequence === id) {
            cancelAnimationFrame(frame);
            report(`Failed · ${String(error)}`);
          }
        },
      );
    };

    const observe: Document['startViewTransition'] = (...args) => {
      const start = performance.now();
      try {
        const transition = original.call(document, ...args);
        track(transition, start, true);
        return transition;
      } catch (error) {
        setResult(`Start failed · ${String(error)}`);
        throw error;
      }
    };

    const onAnimationStart = (event: AnimationEvent) => {
      const { target, animationName } = event;
      if (
        !(target instanceof Element) ||
        !target.hasAttribute('data-from-map') ||
        event.pseudoElement
      ) {
        return;
      }
      const animation = target
        .getAnimations()
        .find(
          (item) =>
            'animationName' in item && item.animationName === animationName,
        );
      if (animation) {
        track(
          {
            ready: Promise.resolve(),
            finished: animation.finished.then(() => undefined),
          },
          performance.now(),
          false,
        );
      }
    };

    document.addEventListener('animationstart', onAnimationStart);
    document.addEventListener('click', onClick, true);
    document.startViewTransition = observe;
    return () => {
      sequence++;
      cancelAnimationFrame(frame);
      document.removeEventListener('animationstart', onAnimationStart);
      document.removeEventListener('click', onClick, true);
      if (document.startViewTransition === observe) {
        document.startViewTransition = original;
      }
    };
  }, [supported]);

  return (
    <div className="pointer-events-none fixed inset-x-2 top-[24%] z-[9999] mx-auto w-fit max-w-[95vw] rounded bg-black/85 px-3 py-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere text-white">
      <strong>
        View Transitions API · {supported ? 'Available' : 'Unsupported'}
      </strong>
      {supported && <div>{result}</div>}
    </div>
  );
};
