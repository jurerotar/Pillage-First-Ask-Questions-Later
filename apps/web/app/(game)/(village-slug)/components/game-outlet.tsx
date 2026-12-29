import { ViewTransition } from 'react';
import { Outlet, useMatches } from 'react-router';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import {
  gameViews,
  preserveMapGrid,
} from 'app/(game)/(village-slug)/utils/game-view-transition';
import './game-outlet.scss';

export const GameOutlet = () => {
  const { preferences } = usePreferences();
  const page = useMatches().at(-1)?.id ?? '';
  const gameView = gameViews.has(page) ? page : undefined;
  const animatedPage = preferences.isReducedMotionModeEnabled
    ? undefined
    : gameView;

  return (
    <ViewTransition
      key={gameView}
      name={animatedPage ? 'game-view' : undefined}
      default="none"
      share="auto"
      onShare={() => {
        // React calls onShare on the outgoing view. The new view supplies data-game-view.
        document.activeViewTransition?.types.add(page);
      }}
    >
      <div
        ref={animatedPage === 'map-page' ? preserveMapGrid : undefined}
        data-game-view={animatedPage}
      >
        <Outlet />
      </div>
    </ViewTransition>
  );
};
