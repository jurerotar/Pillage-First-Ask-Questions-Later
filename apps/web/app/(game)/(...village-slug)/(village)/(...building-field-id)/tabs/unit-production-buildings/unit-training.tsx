import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { troopTrainingBuildingConfigMap } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/troop-training-building-config';
import { UnitAttributes } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-attributes';
import { UnitCard } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-card';
import { UnitCost } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-cost';
import { UnitOverview } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-overview';
import { UnitRequirements } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/unit-card/unit-requirements';
import { useUnitResearch } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-unit-research';
import { useUnits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/hooks/use-units';
import { UnitOwnedTroops } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/unit-production-buildings/components/unit-owned-troops';
import { UnitRecruitment } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/unit-production-buildings/components/unit-recruitment';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { TroopTrainingTable } from 'app/(game)/(...village-slug)/components/troop-training-table';
import { useTabParam } from 'app/(game)/(...village-slug)/hooks/routes/use-tab-param';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Text } from 'app/components/text';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

export const UnitTraining = () => {
  const { t } = useTranslation();
  const { getTribeUnitsByCategory } = useUnits();
  const { isUnitResearched } = useUnitResearch();
  const { buildingField } = use(BuildingFieldContext);

  const buildingId = buildingField!.buildingId as TroopTrainingBuildingId;

  const { category } = troopTrainingBuildingConfigMap.get(buildingId)!;

  const units = getTribeUnitsByCategory(category);
  const tabs = useMemo(() => units.map((unit) => unit.id), [units]);
  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    `${buildingId.toLowerCase()}-unit-training-tab`,
    tabs[0],
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Train units')}</Text>}>
          <Bookmark tab="train" />
          <InformationPopover ariaLabel={t('Train units')}>
            <Text>
              {t(
                'Select the type and number of units to train. Once queued, units will be trained one at a time, in the order you queued them in.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <TroopTrainingTable buildingId={buildingId} />
      <Tabs
        value={tabs[tabIndex] ?? tabs[0]}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          {units.map(({ id }) => (
            <Tab
              key={id}
              value={id}
            >
              <div className="inline-flex items-center gap-2">
                <Icon
                  type={unitIdToUnitIconMapper(id)}
                  className="size-4"
                />
                {t(`UNITS.${id}.NAME`)}
              </div>
            </Tab>
          ))}
        </TabList>
        {units.map(({ id }) => (
          <TabPanel
            key={id}
            value={id}
          >
            <UnitCard unitId={id}>
              <UnitOverview showUnitLevel />
              <UnitOwnedTroops />
              <UnitAttributes />
              <UnitCost />
              {!isUnitResearched(id) && <UnitRequirements />}
              <UnitRecruitment />
            </UnitCard>
          </TabPanel>
        ))}
      </Tabs>
    </Section>
  );
};
