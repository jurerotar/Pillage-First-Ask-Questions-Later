import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPencil } from 'react-icons/lu';
import { Link } from 'react-router';
import type { Route } from '@react-router/types/app/(game)/(...village-slug)/(overview)/+types/page';
import { TroopTrainingQueue } from 'app/(game)/(...village-slug)/(overview)/components/troop-training-queue';
import { VillageConstructionTable } from 'app/(game)/(...village-slug)/(overview)/components/village-construction-table';
import { AcademyResearchTable } from 'app/(game)/(...village-slug)/components/academy-research-table';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { CageProductionTable } from 'app/(game)/(...village-slug)/components/cage-production-table';
import { CulturePoints } from 'app/(game)/(...village-slug)/components/culture-points';
import { GatherersHutGatheringExpeditionTable } from 'app/(game)/(...village-slug)/components/gatherers-hut-gathering-expedition-table';
import { HuntersLodgeHuntingPartyTable } from 'app/(game)/(...village-slug)/components/hunters-lodge-hunting-party-table';
import { MainBuildingDemolitionTable } from 'app/(game)/(...village-slug)/components/main-building-demolition-table';
import { MerchantMovementTable } from 'app/(game)/(...village-slug)/components/merchant-movement-table';
import { SmithyImprovementTable } from 'app/(game)/(...village-slug)/components/smithy-improvement-table';
import { TownHallCelebrationTable } from 'app/(game)/(...village-slug)/components/town-hall-celebration-table';
import { TroopTrainingTable } from 'app/(game)/(...village-slug)/components/troop-training-table';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useCageProductionQueue } from 'app/(game)/(...village-slug)/hooks/use-cage-production-queue';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { Separator } from 'app/components/ui/separator';

const OverviewPage = ({ params }: Route.ComponentProps) => {
  const { serverSlug, villageSlug } = params;

  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const tribe = useTribe();
  const { eventsByType: trainingEvents } = useEventsByType('troopTraining');
  const { batches: animalCageBatches } = useCageProductionQueue(
    'animalCageProduction',
  );
  const { batches: trapperCageBatches } = useCageProductionQueue(
    'trapperCageProduction',
  );
  const activeHealingBuildings = (['HOSPITAL', 'ASCLEPEION'] as const).filter(
    (buildingId) =>
      trainingEvents.some((event) => event.buildingId === buildingId),
  );

  const [
    doesAcademyExist,
    doesSmithyExist,
    doesMarketplaceExist,
    doesBreweryExist,
    doesHuntersLodgeExist,
    doesGatherersHutExist,
    doesTownHallExist,
    mainBuilding,
  ] = useMemo(() => {
    const fields = currentVillage.buildingFields;

    let hasAcademyBuilding = false;
    let hasSmithyBuilding = false;
    let hasMarketplaceBuilding = false;
    let hasBreweryBuilding = false;
    let hasHuntersLodgeBuilding = false;
    let hasGatherersHutBuilding = false;
    let hasTownHallBuilding = false;
    let mainBuilding: (typeof fields)[number] | undefined;

    for (const field of fields) {
      const id = field.buildingId;

      switch (id) {
        case 'TOWN_HALL': {
          hasTownHallBuilding = true;
          break;
        }
        case 'ACADEMY': {
          hasAcademyBuilding = true;
          break;
        }
        case 'SMITHY': {
          hasSmithyBuilding = true;
          break;
        }
        case 'MARKETPLACE': {
          hasMarketplaceBuilding = true;
          break;
        }
        case 'BREWERY': {
          hasBreweryBuilding = true;
          break;
        }
        case 'HUNTERS_LODGE': {
          hasHuntersLodgeBuilding = true;
          break;
        }
        case 'GATHERERS_HUT': {
          hasGatherersHutBuilding = true;
          break;
        }
        case 'MAIN_BUILDING': {
          mainBuilding = field;
          break;
        }
      }
    }

    return [
      hasAcademyBuilding,
      hasSmithyBuilding,
      hasMarketplaceBuilding,
      hasBreweryBuilding,
      hasHuntersLodgeBuilding,
      hasGatherersHutBuilding,
      hasTownHallBuilding,
      mainBuilding,
    ] as const;
  }, [currentVillage.buildingFields]);

  const isMainBuildingAboveLevel10 = (mainBuilding?.level ?? 0) >= 10;
  const mainBuildingName = t('BUILDINGS.MAIN_BUILDING.NAME');
  const academyName = t('BUILDINGS.ACADEMY.NAME');
  const smithyName = t('BUILDINGS.SMITHY.NAME');
  const marketplaceName = t('BUILDINGS.MARKETPLACE.NAME');
  const breweryName = t('BUILDINGS.BREWERY.NAME');
  const huntersLodgeName = t('BUILDINGS.HUNTERS_LODGE.NAME');
  const gatherersHutName = t('BUILDINGS.GATHERERS_HUT.NAME');
  const townHallName = t('BUILDINGS.TOWN_HALL.NAME');

  const title = `${t('Overview')} | Pillage First! - ${serverSlug} - ${villageSlug}`;

  return (
    <PageContents>
      <title>{title}</title>
      <SectionHeader
        title={
          <Text
            as="h1"
            className="[text-box:trim-both_cap_alphabetic]"
          >
            {currentVillage.name}
          </Text>
        }
      >
        {mainBuilding && mainBuilding.level > 0 && (
          <Link
            to={`../village/${mainBuilding.id}?tab=village-management`}
            relative="path"
            className={buttonVariants({
              variant: 'ghost',
              size: 'icon',
              className: 'shrink-0 text-muted-foreground',
            })}
            aria-label={t('Rename village')}
          >
            <LuPencil aria-hidden="true" />
          </Link>
        )}
        <InformationPopover ariaLabel={t('Village overview')}>
          <Text>
            {t(
              'Village overview allows you to track construction queue, active troop training, smithy and academy queues, monitor merchant availability and movements, hunting parties, gathering expeditions and ongoing celebrations.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
      <Section>
        <CulturePoints />
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{t('Construction')}</Text>
          <VillageConstructionTable />
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{t('Demolition')}</Text>
          {!isMainBuildingAboveLevel10 && (
            <span>
              {t(
                'You need to upgrade the {{buildingName}} to level 10 before you can start demolishing buildings.',
                { buildingName: mainBuildingName },
              )}
            </span>
          )}
          {isMainBuildingAboveLevel10 && <MainBuildingDemolitionTable />}
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{t('Troop training')}</Text>
          <TroopTrainingQueue buildingId="BARRACKS" />
          <Separator orientation="horizontal" />
          <TroopTrainingQueue buildingId="STABLE" />
          <Separator orientation="horizontal" />
          <TroopTrainingQueue buildingId="WORKSHOP" />
          <Separator orientation="horizontal" />
          <TroopTrainingQueue buildingId="GREAT_BARRACKS" />
          <Separator orientation="horizontal" />
          <TroopTrainingQueue buildingId="GREAT_STABLE" />
          <Separator orientation="horizontal" />
          <TroopTrainingQueue buildingId="RESIDENCE" />
        </SectionContent>
        {activeHealingBuildings.length > 0 && (
          <>
            <Separator orientation="horizontal" />
            <SectionContent>
              <Text as="h2">{t('Heal wounded troops')}</Text>
              {activeHealingBuildings.map((buildingId) => (
                <SectionContent key={buildingId}>
                  <Text as="h3">{t(`BUILDINGS.${buildingId}.NAME`)}</Text>
                  <TroopTrainingTable buildingId={buildingId} />
                </SectionContent>
              ))}
            </SectionContent>
          </>
        )}
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{huntersLodgeName}</Text>
          {!doesHuntersLodgeExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can start hunting parties.',
                { buildingName: huntersLodgeName },
              )}
            </span>
          )}
          {doesHuntersLodgeExist && <HuntersLodgeHuntingPartyTable />}
          {animalCageBatches.length > 0 && (
            <SectionContent>
              <Text as="h3">{t('Animal cages')}</Text>
              <CageProductionTable
                type="animalCageProduction"
                batches={animalCageBatches}
              />
            </SectionContent>
          )}
        </SectionContent>
        {trapperCageBatches.length > 0 && (
          <>
            <Separator orientation="horizontal" />
            <SectionContent>
              <Text as="h2">{t('Trapper cages')}</Text>
              <CageProductionTable
                type="trapperCageProduction"
                batches={trapperCageBatches}
              />
            </SectionContent>
          </>
        )}
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{gatherersHutName}</Text>
          {!doesGatherersHutExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can start gathering expeditions.',
                { buildingName: gatherersHutName },
              )}
            </span>
          )}
          {doesGatherersHutExist && <GatherersHutGatheringExpeditionTable />}
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{academyName}</Text>
          {!doesAcademyExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can start research.',
                { buildingName: academyName },
              )}
            </span>
          )}
          {doesAcademyExist && <AcademyResearchTable />}
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{smithyName}</Text>
          {!doesSmithyExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can improve troops.',
                { buildingName: smithyName },
              )}
            </span>
          )}
          {doesSmithyExist && <SmithyImprovementTable />}
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{marketplaceName}</Text>
          {!doesMarketplaceExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can dispatch merchants.',
                { buildingName: marketplaceName },
              )}
            </span>
          )}
          {doesMarketplaceExist && <MerchantMovementTable />}
        </SectionContent>
        <Separator orientation="horizontal" />
        <SectionContent>
          <Text as="h2">{townHallName}</Text>
          {!doesTownHallExist && (
            <span>
              {t(
                'You need to build the {{buildingName}} before you can organize celebrations.',
                { buildingName: townHallName },
              )}
            </span>
          )}
          {doesTownHallExist && <TownHallCelebrationTable />}
        </SectionContent>
        {tribe === 'teutons' && (
          <>
            <Separator orientation="horizontal" />
            <Section>
              <Text as="h2">{breweryName}</Text>
              {!doesBreweryExist && (
                <span>
                  {t(
                    'You need to build the {{buildingName}} before you can organize celebrations.',
                    { buildingName: breweryName },
                  )}
                </span>
              )}
              <Alert variant="warning">
                {t('This section is still under development')}
              </Alert>
            </Section>
          </>
        )}
      </Section>
    </PageContents>
  );
};

export default OverviewPage;
