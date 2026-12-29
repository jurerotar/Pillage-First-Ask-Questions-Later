import { memo, Suspense } from 'react';
import { Outlet, type ShouldRevalidateFunction } from 'react-router';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/+types/layout';
import { useMediaQuery } from 'app/(game)/(...village-slug)/hooks/dom/use-media-query';
import { ConstructionQueue } from 'app/(game)/(...village-slug)/layout/components/construction-queue';
import { MobileBottomNavigation } from 'app/(game)/(...village-slug)/layout/components/navigation/mobile-bottom-navigation';
import { TopNavigation } from 'app/(game)/(...village-slug)/layout/components/navigation/top-navigation';
import { PreferencesUpdater } from 'app/(game)/(...village-slug)/layout/components/preferences-updater';
import { TroopList } from 'app/(game)/(...village-slug)/layout/components/troop-list';
import { TroopMovements } from 'app/(game)/(...village-slug)/layout/components/troop-movements';
import { CurrentVillageBuildingQueueContextProvider } from 'app/(game)/(...village-slug)/providers/current-village-building-queue-provider';
import { CurrentVillageComputedEffectsProvider } from 'app/(game)/(...village-slug)/providers/current-village-computed-effects-provider';
import { CurrentVillageLiveResourcesProvider } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-provider';
import { GameLayoutProvider } from 'app/(game)/(...village-slug)/providers/game-layout-provider';
import { VillageSlugProvider } from 'app/(game)/(...village-slug)/providers/village-slug-provider';
import { GameStartupContentReady } from 'app/(game)/components/game-startup-splash';
import { Tooltip } from 'app/components/tooltip';
import { Spinner } from 'app/components/ui/spinner';
import { useDialog } from 'app/hooks/use-dialog';
import { lazyWithRetry } from 'app/utils/imports';

const DeveloperToolsConsole = lazyWithRetry(async () => ({
  default: (
    await import(
      'app/(game)/(...village-slug)/layout/components/developer-tools/developer-tools-console'
    )
  ).DeveloperToolsConsole,
}));

const PageFallback = () => {
  return (
    <div className="flex items-center justify-center h-[calc(100vh-12rem)] lg:h-[calc(100vh-4.75rem)]">
      <Spinner className="size-16" />
    </div>
  );
};

export const clientLoader = async ({ params }: Route.ClientLoaderArgs) => {
  const { villageSlug } = params;

  return {
    villageSlug,
  };
};

export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentParams,
  nextParams,
}) => {
  return currentParams.villageSlug !== nextParams.villageSlug;
};

const GameLayout = memo<Route.ComponentProps>(
  ({ params }) => {
    const { villageSlug } = params;
    const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
    const {
      isOpen: isDeveloperToolsOpen,
      hasOpened: hasDeveloperToolsOpened,
      toggleModal: toggleDeveloperTools,
    } = useDialog();

    return (
      <div className="[-webkit-touch-callout:none]">
        <VillageSlugProvider villageSlug={villageSlug}>
          <CurrentVillageComputedEffectsProvider>
            <CurrentVillageLiveResourcesProvider>
              <CurrentVillageBuildingQueueContextProvider>
                <GameLayoutProvider>
                  <Tooltip
                    id="general-tooltip"
                    className="text-xs!"
                  />
                  <TopNavigation
                    onDeveloperToolsToggle={toggleDeveloperTools}
                  />
                  <TroopMovements />
                  <Suspense fallback={<PageFallback />}>
                    <Outlet />
                    <GameStartupContentReady />
                  </Suspense>
                  <ConstructionQueue />
                  <TroopList />
                  {!isWiderThanLg && (
                    <MobileBottomNavigation
                      onDeveloperToolsToggle={toggleDeveloperTools}
                    />
                  )}
                  <PreferencesUpdater />
                  {hasDeveloperToolsOpened && (
                    <Suspense fallback={null}>
                      <DeveloperToolsConsole
                        isOpen={isDeveloperToolsOpen}
                        onOpenChange={toggleDeveloperTools}
                      />
                    </Suspense>
                  )}
                </GameLayoutProvider>
              </CurrentVillageBuildingQueueContextProvider>
            </CurrentVillageLiveResourcesProvider>
          </CurrentVillageComputedEffectsProvider>
        </VillageSlugProvider>
      </div>
    );
  },
  (prev, next) => {
    return prev.params.villageSlug === next.params.villageSlug;
  },
);

export default GameLayout;
