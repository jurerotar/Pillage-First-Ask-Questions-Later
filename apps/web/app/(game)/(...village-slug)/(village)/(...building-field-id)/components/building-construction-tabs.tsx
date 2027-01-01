import { use, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuSearch } from 'react-icons/lu';
import { buildings } from '@pillage-first/game-assets/buildings';
import type { Building } from '@pillage-first/types/models/building';
import { partition } from '@pillage-first/utils/array';
import { assessBuildingRequirements } from '@pillage-first/utils/game/building-requirements';
import { BuildingActions } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-actions';
import { BuildingBenefits } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-benefits';
import { BuildingCard } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-card';
import { BuildingCost } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-cost';
import { BuildingOverview } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-overview';
import { BuildingRequirements } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-requirements';
import { BuildingUnfinishedNotice } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/components/building-card/building-unfinished-notice';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { useTabParam } from 'app/(game)/(...village-slug)/hooks/routes/use-tab-param';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { CurrentVillageBuildingQueueContext } from 'app/(game)/(...village-slug)/providers/current-village-building-queue-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Input } from 'app/components/ui/input';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';

const tabs = ['infrastructure', 'military', 'resources'];

type BuildingCategoryPanelProps =
  | { buildingCategory: Building['category']; search?: never }
  | { buildingCategory?: never; search: string };

const BuildingConstructionList = ({
  buildingCategory,
  search = '',
}: BuildingCategoryPanelProps) => {
  const { t, i18n } = useTranslation();
  const tribe = useTribe();
  const {
    buildingFieldId,
    maxLevelByBuildingId,
    buildingIdsInQueue,
    nextInstanceNumberByBuildingId,
  } = use(BuildingFieldContext);
  const { getBuildingEventQueue } = use(CurrentVillageBuildingQueueContext);

  const shouldAllowUnmetRequirementsForScheduledConstruction =
    getBuildingEventQueue(buildingFieldId).length > 0;

  const buildingsByCategory = useMemo(
    () =>
      buildings.filter(({ category }) => {
        return buildingCategory
          ? category === buildingCategory
          : category !== 'resource-production';
      }),
    [buildingCategory],
  );

  const assessments = useMemo(() => {
    return new Map<
      Building['id'],
      ReturnType<typeof assessBuildingRequirements>
    >(
      buildingsByCategory.map((building) => [
        building.id,
        assessBuildingRequirements({
          building,
          tribe,
          maxLevelByBuildingId,
          buildingIdsInQueue,
        }),
      ]),
    );
  }, [buildingsByCategory, tribe, maxLevelByBuildingId, buildingIdsInQueue]);

  const availableBuildings = useMemo(() => {
    return buildingsByCategory.filter((building) => {
      const buildingConstructionReadinessAssessment = assessments.get(
        building.id,
      )!;

      if (buildingConstructionReadinessAssessment.canBuild) {
        return true;
      }

      for (const assessment of buildingConstructionReadinessAssessment.assessedRequirements) {
        if (
          (assessment.type === 'tribe' && assessment.tribe !== tribe) ||
          (assessment.type === 'amount' &&
            assessment.amount === 1 &&
            !assessment.fulfilled)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [buildingsByCategory, assessments, tribe]);

  const sortedAvailableBuildings = useMemo(() => {
    const [buildableBuildings, nonBuildableBuildings] = partition(
      availableBuildings,
      (building) => assessments.get(building.id)!.canBuild,
    );

    return [...buildableBuildings, ...nonBuildableBuildings];
  }, [availableBuildings, assessments]);

  const query = search.normalize().toLocaleLowerCase(i18n.resolvedLanguage);

  const visibleBuildings = sortedAvailableBuildings.filter(({ id }) => {
    return (
      !query ||
      t(`BUILDINGS.${id}.NAME`, { defaultValue: '' })
        .normalize()
        .toLocaleLowerCase(i18n.resolvedLanguage)
        .includes(query)
    );
  });

  if (visibleBuildings.length === 0) {
    return (
      <SectionContent>
        <Text>
          {query
            ? t('No buildings match your search.')
            : t('No buildings available')}
        </Text>
      </SectionContent>
    );
  }

  return (
    <SectionContent>
      <section className="flex flex-col gap-2">
        {visibleBuildings.map((building: Building) => (
          <div
            key={building.id}
            className="p-2 border border-border"
          >
            <BuildingCard
              buildingId={building.id}
              buildingInstanceNumber={nextInstanceNumberByBuildingId.get(
                building.id,
              )}
              buildingConstructionReadinessAssessment={assessments.get(
                building.id,
              )}
              shouldAllowUnmetRequirementsForScheduledConstruction={
                shouldAllowUnmetRequirementsForScheduledConstruction
              }
            >
              <BuildingOverview />
              <BuildingUnfinishedNotice />
              <BuildingBenefits />
              <BuildingCost />
              <BuildingRequirements />
              <BuildingActions />
            </BuildingCard>
          </div>
        ))}
      </section>
    </SectionContent>
  );
};

export const BuildingConstructionTabs = () => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const query = search.trim();

  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'building-construction-tab',
    tabs[0],
  );

  return (
    <>
      <SectionHeader title={<Text as="h1">{t('Construct new building')}</Text>}>
        <InformationPopover ariaLabel={t('Construct new building')}>
          <Text>
            {t(
              'Choose an infrastructure, military or resource building to construct on this empty building field.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <search className="relative w-64 max-w-full">
        <LuSearch
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          className="pl-9!"
          aria-label={t('Search buildings')}
          placeholder={t('Search buildings...')}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      </search>
      {query ? (
        <Section>
          <BuildingConstructionList search={query} />
        </Section>
      ) : (
        <Tabs
          value={tabs[tabIndex] ?? tabs[0]}
          onValueChange={(value) => {
            navigateToTab(value);
          }}
        >
          <TabList>
            <Tab value="infrastructure">{t('Infrastructure')}</Tab>
            <Tab value="military">{t('Military')}</Tab>
            <Tab value="resources">{t('Resources')}</Tab>
          </TabList>
          <TabPanel value="infrastructure">
            <Section>
              <SectionContent>
                <SectionHeader
                  title={<Text as="h2">{t('Infrastructure buildings')}</Text>}
                >
                  <InformationPopover ariaLabel={t('Infrastructure buildings')}>
                    <Text>
                      {t(
                        'Buildings focused on providing village services, growth and utility. They generally support administration and logistics rather than producing raw resources.',
                      )}
                    </Text>
                  </InformationPopover>
                </SectionHeader>
              </SectionContent>
              <SectionContent>
                <BuildingConstructionList buildingCategory="infrastructure" />
              </SectionContent>
            </Section>
          </TabPanel>
          <TabPanel value="military">
            <Section>
              <SectionContent>
                <SectionHeader
                  title={<Text as="h2">{t('Military buildings')}</Text>}
                >
                  <InformationPopover ariaLabel={t('Military buildings')}>
                    <Text>
                      {t(
                        'Buildings focused on raising, upgrading and supporting armed forces and village defense. This category covers training, unit production, upgrades and defensive capabilities that increase a village’s combat effectiveness.',
                      )}
                    </Text>
                  </InformationPopover>
                </SectionHeader>
              </SectionContent>
              <SectionContent>
                <BuildingConstructionList buildingCategory="military" />
              </SectionContent>
            </Section>
          </TabPanel>
          <TabPanel value="resources">
            <Section>
              <SectionContent>
                <SectionHeader
                  title={<Text as="h2">{t('Resource buildings')}</Text>}
                >
                  <InformationPopover ariaLabel={t('Resource buildings')}>
                    <Text>
                      {t('Buildings focused on improving village economy.')}
                    </Text>
                  </InformationPopover>
                </SectionHeader>
              </SectionContent>
              <SectionContent>
                <BuildingConstructionList buildingCategory="resource-booster" />
              </SectionContent>
            </Section>
          </TabPanel>
        </Tabs>
      )}
    </>
  );
};
