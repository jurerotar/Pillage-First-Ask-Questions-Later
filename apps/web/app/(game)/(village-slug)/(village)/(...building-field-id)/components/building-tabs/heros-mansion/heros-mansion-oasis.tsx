import { useTranslation } from 'react-i18next';
import { LuEllipsis } from 'react-icons/lu';
import { Link } from 'react-router';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { useOccupiableOasisInRange } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/heros-mansion/hooks/use-occupiable-oasis-in-range';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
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
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { useDialog } from 'app/hooks/use-dialog';

type OccupiableOasis = ReturnType<
  typeof useOccupiableOasisInRange
>['occupiableOasisInRange'][number];

type OasisProps = {
  oasis: OccupiableOasis['oasis'];
};

const OasisBonusIcons = ({ oasis }: OasisProps) => {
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

type OccupiableOasisSlotProps = {
  onAbandon: (oasis: OccupiableOasis['oasis']) => void;
  isOccupiedByCurrentVillage: boolean;
  occupiableOasis: OccupiableOasis;
};

const OccupiableOasisSlot = ({
  onAbandon,
  isOccupiedByCurrentVillage,
  occupiableOasis,
}: OccupiableOasisSlotProps) => {
  const { t } = useTranslation();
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
        {isOccupiedByCurrentVillage && (
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={t('Actions')}
                  title={t('Actions')}
                >
                  <LuEllipsis aria-hidden="true" />
                </Button>
              }
            />
            <PopoverContent
              align="end"
              aria-label={t('Actions')}
              className="w-40"
            >
              <div className="flex flex-col gap-1">
                <PopoverClose
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-start"
                      onClick={() => onAbandon(oasis)}
                    >
                      {t('Abandon oasis')}
                    </Button>
                  }
                />
              </div>
            </PopoverContent>
          </Popover>
        )}
      </TableCell>
    </TableRow>
  );
};

export const HerosMansionOasis = () => {
  const { t } = useTranslation();
  const {
    isOpen,
    openModal,
    closeModal,
    data: oasis,
  } = useDialog<OccupiableOasis['oasis']>();
  const {
    occupiableOasisInRange,
    oasisOccupiedByCurrentVillage,
    abandonOasis,
  } = useOccupiableOasisInRange();

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Oasis')}</Text>}>
          <Bookmark tab="oasis" />
          <InformationPopover ariaLabel={t('Oasis')}>
            <Text>
              {t(
                "A village can occupy an oasis if it attacks the oasis and subdues all the animals that are present. The attack must also include a hero, who must survive the attack. The oasis will only be captured if there is a level 10, 15 or 20 hero's mansion built in the attacking village, and can still have an empty oasis slot (1 on level 10, 2 on level 15 and 3 on level 20).",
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
                  onAbandon={openModal}
                  key={occupiableOasis.oasis.id}
                  isOccupiedByCurrentVillage={oasisOccupiedByCurrentVillage.includes(
                    occupiableOasis,
                  )}
                  occupiableOasis={occupiableOasis}
                />
              ))}
            </TableBody>
          </Table>
        </OverflowContainer>
      </SectionContent>
      {oasis && (
        <ConfirmationDialog
          open={isOpen}
          title={t('Abandon oasis?')}
          description={t(
            'Abandoning the oasis at ({{x}} | {{y}}) will remove its resource production bonus.',
            { x: oasis.coordinates.x, y: oasis.coordinates.y },
          )}
          confirmLabel={t('Abandon oasis')}
          onClose={closeModal}
          onConfirm={() => abandonOasis({ oasisTileId: oasis.id })}
        />
      )}
    </Section>
  );
};
