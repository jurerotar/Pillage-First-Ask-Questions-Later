import { useTranslation } from 'react-i18next';
import { UnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/academy/components/unit-research';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { UnitCard } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { UnitCost } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-cost';
import { UnitOverview } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-overview';
import { UnitRequirements } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-requirements';
import { useUnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-research';
import { assessUnitResearchReadiness } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/utils/unit-research-requirements';
import { AcademyResearchTable } from 'app/(game)/(...village-slug)/components/academy-research-table';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

export const AcademyUnitResearch = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { researchableUnits, isUnitResearched } = useUnitResearch();

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Unit research')}</Text>}>
          <Bookmark tab="unit-research" />
          <InformationPopover ariaLabel={t('Unit research')}>
            <Text>
              {t(
                'To be able to train stronger units, you will need to do research in your academy. The more this building is upgraded, the more you will have access to advanced research.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <AcademyResearchTable />
      </SectionContent>
      <SectionContent>
        <ul className="flex flex-col gap-2">
          {researchableUnits.map(({ id }) => {
            const { canResearch } = assessUnitResearchReadiness(
              id,
              currentVillage,
            );
            const isResearched = isUnitResearched(id);

            return (
              <li key={id}>
                <div className="p-2 border border-border">
                  <UnitCard unitId={id}>
                    <UnitOverview />
                    {isResearched && <UnitCost />}

                    <UnitResearch />
                    {!isResearched && !canResearch && <UnitRequirements />}
                  </UnitCard>
                </div>
              </li>
            );
          })}
        </ul>
      </SectionContent>
    </Section>
  );
};
