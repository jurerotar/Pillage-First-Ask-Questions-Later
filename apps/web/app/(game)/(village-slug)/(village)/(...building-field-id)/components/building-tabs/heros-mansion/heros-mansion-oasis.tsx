import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { useOccupiableOasisInRange } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/heros-mansion/hooks/use-occupiable-oasis-in-range';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import {
  useMeetsBuildingRequirements,
  useVillageBuilding,
} from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import { useTabParam } from 'app/(game)/(village-slug)/hooks/routes/use-tab-param';
import { useMe } from 'app/(game)/(village-slug)/hooks/use-me';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import {
  getOasisBonusIconType,
  getOasisBonusLabel,
} from 'app/components/icons/utils/icons';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { Tab, TabList, TabPanel, Tabs } from 'app/components/ui/tabs';
import { useDialog } from 'app/hooks/use-dialog';

const tabs = ['occupied-oasis', 'oasis-within-reach'];

type UnoccupiedOasisSlotProps = {
  heroMansionLevel: number;
  heroMansionLevelRequirement: number;
};

const UnoccupiedOasisSlot = ({
  heroMansionLevel,
  heroMansionLevelRequirement,
}: UnoccupiedOasisSlotProps) => {
  const { t } = useTranslation();

  return (
    <TableRow>
      <TableCell
        className="text-left"
        colSpan={3}
      >
        <Text>
          {heroMansionLevel >= heroMansionLevelRequirement
            ? t('Free oasis slot')
            : t(
                "Next oasis slot available at Hero's mansion level {{heroMansionLevelRequirement}}",
                {
                  heroMansionLevelRequirement,
                },
              )}
        </Text>
      </TableCell>
    </TableRow>
  );
};

type OccupiableOasis = ReturnType<
  typeof useOccupiableOasisInRange
>['occupiableOasisInRange'][number];

type OasisBonusIconsProps = {
  oasis: OccupiableOasis['oasis'];
};

const OasisBonusIcons = ({ oasis }: OasisBonusIconsProps) => {
  if (oasis.bonusType === null) {
    return null;
  }

  return (
    <span className="inline-flex items-center gap-1">
      <Icon
        type={getOasisBonusIconType(oasis.resource, oasis.bonusType)}
        className="flex size-5"
      />
      <span>{getOasisBonusLabel(oasis.bonusType)}</span>
    </span>
  );
};

type OccupiedOasisSlotProps = {
  occupiedOasis: OccupiableOasis;
};

const OccupiedOasisSlot = ({ occupiedOasis }: OccupiedOasisSlotProps) => {
  const { t } = useTranslation();
  const { abandonOasis } = useOccupiableOasisInRange();
  const { isOpen, openModal, closeModal } = useDialog();

  const { x, y } = occupiedOasis.oasis.coordinates;

  return (
    <TableRow>
      <TableCell>
        <Text variant="link">
          <Link to={`../map?x=${x}&y=${y}`}>
            ({x} | {y})
          </Link>
        </Text>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <OasisBonusIcons oasis={occupiedOasis.oasis} />
      </TableCell>
      <TableCell>
        <Button
          size="fit"
          onClick={() => openModal()}
        >
          {t('Abandon oasis')}
        </Button>
        <ConfirmationDialog
          open={isOpen}
          title={t('Abandon oasis?')}
          description={t(
            'Abandoning the oasis at ({{x}} | {{y}}) will remove its resource production bonus.',
            { x, y },
          )}
          confirmLabel={t('Abandon oasis')}
          onClose={closeModal}
          onConfirm={() =>
            abandonOasis({ oasisTileId: occupiedOasis.oasis.id })
          }
        />
      </TableCell>
    </TableRow>
  );
};

type OccupiableOasisSlotActionsProps = {
  occupiableOasis: OccupiableOasis;
  freeSlots: number;
};

const OccupiableOasisSlotActions = ({
  occupiableOasis,
  freeSlots,
}: OccupiableOasisSlotActionsProps) => {
  const { oasis, player } = occupiableOasis;

  const { t } = useTranslation();
  const { player: me } = useMe();
  const hasRallyPoint = useMeetsBuildingRequirements([['RALLY_POINT', 1]]);
  const { villageTroops } = useVillageTroops();
  const { currentVillage } = useCurrentVillage();

  const isHeroAvailable = useMemo(() => {
    return villageTroops.some(
      ({ unitId, tileId, sourceTileId }) =>
        unitId === 'HERO' &&
        tileId === currentVillage.tileId &&
        sourceTileId === currentVillage.tileId,
    );
  }, [villageTroops, currentVillage.tileId]);

  const isOccupiedByPlayer = player !== null && player.id === me.id;

  if (isOccupiedByPlayer) {
    return <Text>{t('You already occupy this oasis')}</Text>;
  }

  if (!hasRallyPoint) {
    return <Text>{t('Build a Rally Point to occupy an oasis.')}</Text>;
  }

  if (!isHeroAvailable) {
    return <Text>{t('Hero is not available')}</Text>;
  }

  if (freeSlots < 1) {
    return <Text>{t('No free slots available')}</Text>;
  }

  return (
    <Link
      className={buttonVariants({ size: 'fit' })}
      to={`../village/39?tab=send-troops&rally-point-send-troops-tab=occupy-oasis&x=${oasis.coordinates.x}&y=${oasis.coordinates.y}`}
    >
      {t('Occupy')}
    </Link>
  );
};

type OccupiableOasisSlotProps = {
  occupiableOasis: OccupiableOasis;
  freeSlots: number;
};

const OccupiableOasisSlot = ({
  occupiableOasis,
  freeSlots,
}: OccupiableOasisSlotProps) => {
  const { oasis, village, player } = occupiableOasis;

  return (
    <TableRow key={oasis.id}>
      <TableCell>
        {player === null && <Text>/</Text>}
        {player !== null && (
          <Text variant="link">
            <Link to={`../profile/${player.slug}`}>{player.name}</Link>
          </Text>
        )}
      </TableCell>
      <TableCell>
        {village === null && <Text>/</Text>}
        {village !== null && (
          <Text variant="link">
            <Link
              to={`../map?x=${village.coordinates.x}&y=${village.coordinates.y}`}
            >
              {village.name} ({village.coordinates.x} | {village.coordinates.y})
            </Link>
          </Text>
        )}
      </TableCell>
      <TableCell>
        <Text variant="link">
          <Link to={`../map?x=${oasis.coordinates.x}&y=${oasis.coordinates.y}`}>
            ({oasis.coordinates.x} | {oasis.coordinates.y})
          </Link>
        </Text>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <OasisBonusIcons oasis={oasis} />
      </TableCell>
      <TableCell>
        <OccupiableOasisSlotActions
          occupiableOasis={occupiableOasis}
          freeSlots={freeSlots}
        />
      </TableCell>
    </TableRow>
  );
};

export const HerosMansionOasis = () => {
  const { t } = useTranslation();
  const { occupiableOasisInRange } = useOccupiableOasisInRange();
  const { currentVillage } = useCurrentVillage();

  const heroMansionLevel = useVillageBuilding('HEROS_MANSION')?.level ?? 0;

  const oasisOccupiedByCurrentVillage = occupiableOasisInRange.filter(
    ({ village }) => {
      return village?.id === currentVillage.id;
    },
  );

  const [firstOccupiedOasis, secondOccupiedOasis, thirdOccupiedOasis]: (
    | OccupiableOasis
    | undefined
  )[] = oasisOccupiedByCurrentVillage;

  const availableSlots = (() => {
    if (heroMansionLevel === 20) {
      return 3;
    }

    if (heroMansionLevel >= 15) {
      return 2;
    }

    if (heroMansionLevel >= 10) {
      return 1;
    }

    return 0;
  })();

  const occupiedSlots = oasisOccupiedByCurrentVillage.length;

  const freeSlots = availableSlots - occupiedSlots;

  const { tabIndex, navigateToTab } = useTabParam(
    tabs,
    'heros-mansion-oasis-tab',
  );

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Oasis management')}</Text>}>
          <Bookmark tab="oasis" />
          <InformationPopover ariaLabel={t('Oasis management')}>
            <Text>
              {t(
                "A village can occupy an oasis if it attacks the oasis and subdues all the animals that are present. The attack must also include a hero, who must survive the attack. The oasis will only be captured if there is a level 10, 15 or 20 hero's mansion built in the attacking village, and can still have an empty oasis slot (1 on level 10, 2 on level 15 and 3 on level 20).",
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <Tabs
        value={tabs[tabIndex] ?? tabs[0]}
        onValueChange={(value) => {
          navigateToTab(value);
        }}
      >
        <TabList>
          <Tab value="occupied-oasis">
            <Text>{t('Occupied oasis')}</Text>
          </Tab>
          <Tab value="oasis-within-reach">
            <Text>{t('Oasis within reach')}</Text>
          </Tab>
        </TabList>
        <TabPanel value="occupied-oasis">
          <SectionContent>
            <SectionHeader title={<Text as="h2">{t('Occupied oasis')}</Text>}>
              <InformationPopover ariaLabel={t('Occupied oasis')}>
                <Text>
                  {t(
                    'Occupied oasis provide a resource production bonus of either 25% or 50% to one or multiple resources. If you choose to abandon an oasis, the abandoned oasis will start to regenerate animals.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>
            <OverflowContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>
                      <Text>{t('Coordinates')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Resources')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Actions')}</Text>
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!!firstOccupiedOasis && (
                    <OccupiedOasisSlot occupiedOasis={firstOccupiedOasis} />
                  )}
                  {!firstOccupiedOasis && (
                    <UnoccupiedOasisSlot
                      heroMansionLevel={heroMansionLevel}
                      heroMansionLevelRequirement={10}
                    />
                  )}
                  {!!secondOccupiedOasis && (
                    <OccupiedOasisSlot occupiedOasis={secondOccupiedOasis} />
                  )}
                  {!secondOccupiedOasis && (
                    <UnoccupiedOasisSlot
                      heroMansionLevel={heroMansionLevel}
                      heroMansionLevelRequirement={15}
                    />
                  )}
                  {!!thirdOccupiedOasis && (
                    <OccupiedOasisSlot occupiedOasis={thirdOccupiedOasis} />
                  )}
                  {!thirdOccupiedOasis && (
                    <UnoccupiedOasisSlot
                      heroMansionLevel={heroMansionLevel}
                      heroMansionLevelRequirement={20}
                    />
                  )}
                </TableBody>
              </Table>
            </OverflowContainer>
          </SectionContent>
        </TabPanel>
        <TabPanel value="oasis-within-reach">
          <SectionContent>
            <SectionHeader
              title={<Text as="h2">{t('Oasis within reach')}</Text>}
            >
              <InformationPopover ariaLabel={t('Oasis within reach')}>
                <Text>
                  {t(
                    'For an oasis to be occupiable, it has to be in a radius of 3 squares around your village. To successfully occupy an oasis, you have to have an empty oasis slot available.',
                  )}
                </Text>
              </InformationPopover>
            </SectionHeader>
            <OverflowContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>
                      <Text>{t('Player')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Village')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Coordinates')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Resources')}</Text>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <Text>{t('Actions')}</Text>
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {occupiableOasisInRange.map((occupiableOasis) => (
                    <OccupiableOasisSlot
                      key={occupiableOasis.oasis.id}
                      freeSlots={freeSlots}
                      occupiableOasis={occupiableOasis}
                    />
                  ))}
                </TableBody>
              </Table>
            </OverflowContainer>
          </SectionContent>
        </TabPanel>
      </Tabs>
    </Section>
  );
};
