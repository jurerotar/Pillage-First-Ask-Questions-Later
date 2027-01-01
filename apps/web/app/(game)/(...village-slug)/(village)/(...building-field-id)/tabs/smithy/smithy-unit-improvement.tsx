import { useTranslation } from 'react-i18next';
import { getSmithyUpgradeableUnitsByTribe } from '@pillage-first/game-assets/utils/units';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { UnitCard } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { UnitOverview } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-overview';
import { useUnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-research';
import { UnitImprovement } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/smithy/components/unit-improvement';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { SmithyImprovementTable } from 'app/(game)/(...village-slug)/components/smithy-improvement-table';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

export const SmithyUnitImprovement = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const { isUnitResearched } = useUnitResearch();

  const upgradableUnits = getSmithyUpgradeableUnitsByTribe(tribe).filter(
    ({ id }) => isUnitResearched(id),
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Improve units')}</Text>}>
          <Bookmark tab="unit-improvement" />
          <InformationPopover ariaLabel={t('Improve units')}>
            <Text>
              {t(
                'The smithy improves the attack and defence values of troops by 1.5% per upgrade. Only researched units can be improved. Upgrades are limited by current smithy level, up to max level of 20. If you choose to demolish your smithy, you will not lose the upgrades to your troops. Each smithy can only work on 1 upgrade at the time, but multiple smithies may work on multiple level upgrades for the same unit at the same time.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <SmithyImprovementTable />
      </SectionContent>
      <SectionContent>
        {upgradableUnits.map(({ id }) => (
          <div
            key={id}
            className="p-2 border border-border"
          >
            <UnitCard unitId={id}>
              <UnitOverview showUnitLevel />
              <UnitImprovement />
            </UnitCard>
          </div>
        ))}
      </SectionContent>
    </Section>
  );
};
