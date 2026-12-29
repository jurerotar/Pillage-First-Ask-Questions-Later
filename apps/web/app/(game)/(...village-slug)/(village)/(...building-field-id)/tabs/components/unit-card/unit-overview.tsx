import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { UnitCardContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { useUnitImprovementLevel } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-improvement-level';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';

type UnitOverviewProps = {
  showUnitLevel?: boolean;
};

const UnitImprovementLevel = () => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();
  const { unitLevel, unitVirtualLevel } = useUnitImprovementLevel(unitId);

  const ongoingUpgradeCount = unitVirtualLevel - unitLevel;

  return (
    <Text className="text-warning font-medium text-sm">
      {t('level {{unitLevel}}', { unitLevel })}
      {ongoingUpgradeCount > 0 && <span> (+ {ongoingUpgradeCount})</span>}
    </Text>
  );
};

export const UnitOverview = ({ showUnitLevel = false }: UnitOverviewProps) => {
  const { unitId } = use(UnitCardContext);
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title={
          <div className="flex flex-wrap gap-2 items-center font-semibold">
            <Icon
              className="size-6 shrink-0"
              type={unitIdToUnitIconMapper(unitId)}
            />
            <Text as="h2">{t(`UNITS.${unitId}.NAME`)}</Text>
            {showUnitLevel && <UnitImprovementLevel />}
          </div>
        }
      >
        <InformationPopover ariaLabel={t(`UNITS.${unitId}.NAME`)}>
          <Text>{t(`UNITS.${unitId}.DESCRIPTION`)}</Text>
        </InformationPopover>
      </SectionHeader>
    </section>
  );
};
