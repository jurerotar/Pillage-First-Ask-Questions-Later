import { type PropsWithChildren, use } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingDataForLevel } from '@pillage-first/game-assets/utils/buildings';
import { BuildingCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

export const BuildingOverview = ({ children }: PropsWithChildren) => {
  const { t } = useTranslation();
  const { buildingId, buildingInstanceNumber } = use(BuildingCardContext);
  const { actualLevel, virtualLevel, isUpgrading, isDowngrading } =
    use(BuildingFieldContext);

  const { building, isMaxLevel: isActualMaxLevel } = getBuildingDataForLevel(
    buildingId,
    actualLevel,
  );
  const buildingName = t(`BUILDINGS.${building.id}.NAME`);

  const buildingHeading =
    buildingInstanceNumber !== undefined && buildingInstanceNumber > 1
      ? `${buildingInstanceNumber}. ${buildingName}`
      : buildingName;

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={<Text as="h2">{buildingHeading}</Text>}>
        {children}
        <InformationPopover ariaLabel={t(`BUILDINGS.${building.id}.NAME`)}>
          <Text>{t(`BUILDINGS.${building.id}.DESCRIPTION`)}</Text>
        </InformationPopover>
      </SectionHeader>
      {(isUpgrading || isDowngrading) && (
        <span className="inline-flex text-warning">
          {t(
            isUpgrading
              ? 'Currently upgrading to level {{level}}'
              : 'Currently downgrading to level {{level}}',
            {
              level: virtualLevel,
            },
          )}
        </span>
      )}
      {isActualMaxLevel && (
        <span className="inline-flex text-green-600">
          {t('{{building}} is fully upgraded', {
            building: t(`BUILDINGS.${building.id}.NAME`),
          })}
        </span>
      )}
    </section>
  );
};
