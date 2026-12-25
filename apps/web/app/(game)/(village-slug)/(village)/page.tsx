import { clsx } from 'clsx';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ITooltip as ReactTooltipProps } from 'react-tooltip';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';
import type { Route } from '@react-router/types/app/(game)/(village-slug)/(village)/+types/page';
import { BuildingField } from 'app/(game)/(village-slug)/(village)/components/building-field';
import resourceMapStyles from 'app/(game)/(village-slug)/(village)/components/resource-map.module.scss';
import {
  getMapLayerStyle,
  ResourceMapGraphic,
  resourceMapAspectRatio,
  villageMapGraphic,
} from 'app/(game)/(village-slug)/(village)/components/resource-map-graphic';
import { VillageMapContext } from 'app/(game)/(village-slug)/(village)/providers/village-map-context';
import { BuildingFieldTooltip } from 'app/(game)/(village-slug)/components/building-field-tooltip';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useBookmarks } from 'app/(game)/(village-slug)/hooks/use-bookmarks';
import { usePreferences } from 'app/(game)/(village-slug)/hooks/use-preferences';
import layoutStyles from 'app/(game)/(village-slug)/layout.module.scss';
import { PageContents } from 'app/components/page-contents';
import { Tooltip } from 'app/components/tooltip';

const resourceViewBuildingFieldIds = Array.from(
  { length: 18 },
  (_, i) => i + 1,
);
const villageViewBuildingFieldIds = Array.from(
  { length: 22 },
  (_, i) => i + 19,
);

const VillagePage = (props: Route.ComponentProps) => {
  const { params, matches } = props;

  const { serverSlug, villageSlug } = params;

  const { t } = useTranslation();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');
  const { currentVillage } = useCurrentVillage();
  const { bookmarks } = useBookmarks();
  const { preferences } = usePreferences();
  const buildingFieldById = useMemo(
    () =>
      new Map<BuildingFieldType['id'], BuildingFieldType>(
        currentVillage.buildingFields.map((buildingField) => [
          buildingField.id,
          buildingField,
        ]),
      ),
    [currentVillage.buildingFields],
  );

  const isResourcesPageOpen = matches.some(
    (match) => match?.id === 'resources-page',
  );
  const isVillagePageOpen = matches.some(
    (match) => match?.id === 'village-page',
  );

  const renderTooltip = useCallback(
    ({
      activeAnchor,
    }: Parameters<NonNullable<ReactTooltipProps['render']>>[0]) => {
      const id = activeAnchor?.getAttribute('data-building-field-id');
      if (!id) {
        return null;
      }

      const buildingFieldId = Number(id);
      const buildingField = buildingFieldById.get(buildingFieldId);

      if (!buildingField) {
        return t('Building site');
      }

      return <BuildingFieldTooltip buildingField={buildingField} />;
    },
    [buildingFieldById, t],
  );

  useEffect(() => {
    const className = layoutStyles['background-image--village'];
    document.body.classList.toggle(className, isVillagePageOpen);

    return () => {
      document.body.classList.remove(className);
    };
  }, [isVillagePageOpen]);

  const title = `${isResourcesPageOpen ? t('Resources') : t('Village')} | Pillage First! - ${serverSlug} - ${villageSlug}`;
  const buildingFieldIds = isResourcesPageOpen
    ? resourceViewBuildingFieldIds
    : villageViewBuildingFieldIds;

  const villageMapContextValue = useMemo(
    () => ({
      bookmarks,
      isWiderThanLg,
      shouldShowBuildingNames: preferences.shouldShowBuildingNames,
    }),
    [bookmarks, isWiderThanLg, preferences.shouldShowBuildingNames],
  );

  return (
    <PageContents>
      <title>{title}</title>
      <Tooltip
        anchorSelect="[data-building-field-id]"
        className="text-xs!"
        closeEvents={{
          mouseleave: true,
        }}
        hidden={!isWiderThanLg}
        render={renderTooltip}
      />
      <main className="flex flex-col items-center justify-center mx-auto px-safe lg:px-0 lg:mt-20 lg:mb-0 max-h-[calc(100dvh-12rem)] standalone:max-h-[calc(100dvh-15rem)] h-screen lg:h-auto lg:max-h-none overflow-x-hidden">
        <VillageMapContext value={villageMapContextValue}>
          <div
            className={clsx(
              'relative scrollbar-hidden max-w-5xl',
              isResourcesPageOpen
                ? resourceMapStyles.map
                : 'aspect-16/10 w-full',
            )}
            style={
              isResourcesPageOpen
                ? { aspectRatio: resourceMapAspectRatio }
                : undefined
            }
          >
            {buildingFieldIds.map((buildingFieldId) => (
              <BuildingField
                buildingField={buildingFieldById.get(buildingFieldId) ?? null}
                buildingFieldId={buildingFieldId}
                key={buildingFieldId}
              />
            ))}
            {isResourcesPageOpen && villageMapGraphic && (
              <div
                className="absolute pointer-events-none"
                style={getMapLayerStyle(villageMapGraphic.layer)}
              >
                <ResourceMapGraphic
                  graphic={villageMapGraphic}
                  to="../village"
                  aria-label={t('Village')}
                />
              </div>
            )}
          </div>
        </VillageMapContext>
      </main>
    </PageContents>
  );
};

export default VillagePage;
