import { use } from 'react';
import { useTranslation } from 'react-i18next';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { isAsclepeion } from '@pillage-first/utils/guards/building';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { UnitAttributes } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-attributes';
import { UnitCard } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { UnitOverview } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-overview';
import { useUnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-research';
import {
  UnitHealing,
  UnitHealingCost,
} from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/unit-production-buildings/components/unit-healing';
import { useWoundedTroops } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/unit-production-buildings/hooks/use-wounded-troops';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { TroopTrainingTable } from 'app/(game)/(...village-slug)/components/troop-training-table';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

export const HospitalTroopTraining = () => {
  const { t } = useTranslation();
  const { buildingField } = use(BuildingFieldContext);
  const { woundedTroops } = useWoundedTroops();
  const { isUnitResearched } = useUnitResearch();

  const buildingId = buildingField!.buildingId as TroopTrainingBuildingId;
  const woundedRecoveryRate = isAsclepeion(buildingId) ? 60 : 40;
  const researchedWoundedTroops = woundedTroops.filter(({ unitId }) => {
    return isUnitResearched(unitId);
  });

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Heal wounded troops')}</Text>}>
          <Bookmark tab="heal" />
          <InformationPopover ariaLabel={t('Heal units')}>
            <div className="flex flex-col gap-2">
              <Text>
                {t(
                  '{{buildingName}} saves {{rate}}% of eligible battle losses as wounded troops. Siege engines, settlers, administrators, and heroes cannot become wounded.',
                  {
                    buildingName: t(`BUILDINGS.${buildingId}.NAME`),
                    rate: woundedRecoveryRate,
                  },
                )}
              </Text>
              <Text>
                {t(
                  'Queued healing uses one shared queue for infantry and cavalry. Wounded troops that are not queued continue decaying by 10% per day and do not consume crop.',
                )}
              </Text>
            </div>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <TroopTrainingTable buildingId={buildingId} />
      <SectionContent>
        {researchedWoundedTroops.length === 0 && (
          <>
            <Text as="h3">{t('Wounded troops')}</Text>
            <Text>{t('No wounded troops are available for healing.')}</Text>
          </>
        )}
        {researchedWoundedTroops.length > 0 &&
          researchedWoundedTroops.map(({ unitId, amount }) => (
            <div
              key={unitId}
              className="p-2 border border-border"
            >
              <UnitCard unitId={unitId}>
                <UnitOverview showUnitLevel />
                <UnitAttributes />
                <UnitHealingCost />
                <UnitHealing woundedAmount={amount} />
              </UnitCard>
            </div>
          ))}
      </SectionContent>
    </Section>
  );
};
