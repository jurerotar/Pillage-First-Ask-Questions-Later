import { clsx } from 'clsx';
import { use, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  calculateHuntersLodgeHuntCost,
  calculateHuntersLodgeHuntDuration,
} from '@pillage-first/game-assets/utils/hunters-lodge';
import { BuildingFieldContext } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import {
  OverflowContainer,
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import {
  EligibleAnimals,
  HuntersLodgeHuntingPartyTable,
  huntingPartyTiers,
  WheatCost,
} from 'app/(game)/(...village-slug)/components/hunters-lodge-hunting-party-table';
import { useCreateEvent } from 'app/(game)/(...village-slug)/hooks/use-create-event';
import { useDeveloperSettings } from 'app/(game)/(...village-slug)/hooks/use-developer-settings';
import { useEventsByType } from 'app/(game)/(...village-slug)/hooks/use-events-by-type';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';
import { CurrentVillageLiveResourcesSnapshotContext } from 'app/(game)/(...village-slug)/providers/current-village-live-resources-context';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { currentVillageCacheKey } from 'app/(game)/constants/query-keys';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { RadioGroup, RadioGroupItem } from 'app/components/ui/radio-group';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';
import { formatTime } from 'app/utils/time';

type HuntingPartyTierTableProps = {
  level: number;
  selectedPartyLevel: number | null;
  onSelectPartyLevel: (partyLevel: number) => void;
};

const HuntingPartyTierTable = ({
  level,
  selectedPartyLevel,
  onSelectPartyLevel,
}: HuntingPartyTierTableProps) => {
  const { t } = useTranslation();
  const { serverSpeed } = useServer();
  const currentResources = use(CurrentVillageLiveResourcesSnapshotContext);
  const { developerSettings } = useDeveloperSettings();

  const { isFreeHuntingPartiesEnabled, isInstantUnitTravelEnabled } =
    developerSettings;
  const eligibleParties = huntingPartyTiers.filter(
    (party) => party.level <= level,
  );

  return (
    <OverflowContainer>
      <RadioGroup
        value={selectedPartyLevel?.toString()}
        onValueChange={(value) => onSelectPartyLevel(Number(value))}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="w-10">
                <span className="sr-only">{t('Selection')}</span>
              </TableHeaderCell>
              <TableHeaderCell>{t('Party')}</TableHeaderCell>
              <TableHeaderCell>{t('Animals')}</TableHeaderCell>
              <TableHeaderCell>{t('Cost')}</TableHeaderCell>
              <TableHeaderCell>{t('Duration')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {eligibleParties.map((party) => {
              const wheatCost = isFreeHuntingPartiesEnabled
                ? 0
                : calculateHuntersLodgeHuntCost(party.level)[3];
              const duration = isInstantUnitTravelEnabled
                ? 0
                : calculateHuntersLodgeHuntDuration(party.level, serverSpeed);
              const isSelected = selectedPartyLevel === party.level;
              const radioValue = party.level.toString();

              return (
                <TableRow
                  key={party.level}
                  aria-selected={isSelected}
                  className={clsx(
                    'cursor-pointer',
                    isSelected && 'bg-muted hover:bg-muted',
                  )}
                  onClick={() => onSelectPartyLevel(party.level)}
                >
                  <TableCell>
                    <RadioGroupItem
                      value={radioValue}
                      aria-label={t('{{partyName}} hunting party', {
                        partyName: t(party.name),
                      })}
                    />
                  </TableCell>
                  <TableCell>{t(party.name)}</TableCell>
                  <TableCell>
                    <EligibleAnimals level={party.level} />
                  </TableCell>
                  <TableCell>
                    <WheatCost
                      amount={wheatCost}
                      availableAmount={currentResources.wheat}
                    />
                  </TableCell>
                  <TableCell>{formatTime(duration)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </RadioGroup>
    </OverflowContainer>
  );
};

export const HuntersLodgeHuntingParty = () => {
  const { t } = useTranslation();
  const { buildingField } = use(BuildingFieldContext);
  const { eventsByType } = useEventsByType('huntersLodgeHunt');
  const { createEvent: createHuntersLodgeHunt } =
    useCreateEvent('huntersLodgeHunt');
  const [selectedPartyLevel, setSelectedPartyLevel] = useState<number | null>(
    null,
  );

  const level = buildingField?.level ?? 0;
  const isHuntingPartyActive = eventsByType.length > 0;

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Hunting party')}</Text>}>
          <Bookmark tab="hunting-party" />
          <InformationPopover ariaLabel={t('Hunting party')}>
            <Text>
              {t(
                "Hunters periodically set out from your village. A successful hunt captures one eligible animal and brings it back to this village. By upgrading Hunter's Lodge, you can start capturing stronger animals.",
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        {isHuntingPartyActive && <HuntersLodgeHuntingPartyTable />}
        {!isHuntingPartyActive && (
          <div className="flex flex-col gap-3">
            <HuntingPartyTierTable
              level={level}
              selectedPartyLevel={selectedPartyLevel}
              onSelectPartyLevel={setSelectedPartyLevel}
            />
            <Button
              disabled={selectedPartyLevel === null}
              size="fit"
              className="self-end"
              onClick={() => {
                if (selectedPartyLevel === null) {
                  return;
                }

                createHuntersLodgeHunt({
                  huntingPartyLevel: selectedPartyLevel,
                  cachesToClearImmediately: [[currentVillageCacheKey]],
                });
              }}
            >
              {t('Start')}
            </Button>
          </div>
        )}
      </SectionContent>
    </Section>
  );
};
