import { use, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import type { CombatDto } from '@pillage-first/types/dtos/combat';
import { calculateBattleUnitCasualties } from '@pillage-first/utils/game/combat';
import { BattleInformationRow } from 'app/(game)/(...village-slug)/components/report/battle-information-row';
import type { BattleReport } from 'app/(game)/(...village-slug)/components/report/report';
import { ReportContext } from 'app/(game)/(...village-slug)/components/report/report';
import {
  UnitTable,
  UnitTableContentRow,
  UnitTableHiddenRow,
  UnitTableLoot,
  UnitTableNoLabelContentRow,
  UnitTablePlayer,
  UnitTableRow,
  UnitTableTitle,
  UnitTableUnitIcons,
} from 'app/(game)/(...village-slug)/components/unit-table';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';

type BattleTableParticipant = {
  troops: Pick<
    | BattleReport['battle']['attacker']['troops']
    | CombatDto['battle']['attacker'],
    'tribe' | 'units' | 'hero'
  >;
  player?: BattleReport['battle']['attacker']['player'];
  village?: BattleReport['battle']['attacker']['village'];
};

type BattleParticipantTableProps = {
  participant: BattleTableParticipant;
  // It cannot be named "role" because it overlaps with native HTML attribute
  participantRole: 'attacker' | 'defender' | 'reinforcement';
};

export const BattleParticipantTable = ({
  participant,
  participantRole,
}: BattleParticipantTableProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const { report: _report } = use(ReportContext);

  const report = _report as BattleReport | CombatDto;
  const { loot, totalCarryCapacity } = report.battle.outcome;
  const { troops, player, village } = participant;

  const visibleUnits = useMemo(
    () => troops.units.filter((unit) => unit.amountBefore !== null),
    [troops.units],
  );

  const {
    troopsBefore,
    troopsAfter,
    troopsLost,
    troopsHospitalized,
    troopsImprisoned,
  } = useMemo(() => {
    const units = visibleUnits;
    const troopsBefore = sortTroops(
      troops.tribe,
      units.map(({ unitId, amountBefore }) => ({
        unitId,
        amount: amountBefore,
      })),
    );

    const troopsAfter = sortTroops(
      troops.tribe,
      units.map(({ unitId, amountAfter }) => ({
        unitId,
        amount: amountAfter,
      })),
    );

    const troopsLost = sortTroops(
      troops.tribe,
      units.map((unit) => ({
        unitId: unit.unitId,
        amount: calculateBattleUnitCasualties(unit),
      })),
    );

    const troopsHospitalized = sortTroops(
      troops.tribe,
      units.map(({ unitId, amountHospitalized, amountBandaged }) => ({
        unitId,
        amount: (amountHospitalized ?? 0) + (amountBandaged ?? 0),
      })),
    );

    const troopsImprisoned = sortTroops(
      troops.tribe,
      units.map(({ unitId, amountImprisoned }) => ({
        unitId,
        amount: amountImprisoned,
      })),
    );

    return {
      troopsBefore,
      troopsAfter,
      troopsLost,
      troopsHospitalized,
      troopsImprisoned,
    };
  }, [troops.tribe, visibleUnits]);

  let totalLosses = 0;
  let totalHospitalized = 0;
  let totalImprisoned = 0;

  for (const unit of visibleUnits) {
    totalLosses += calculateBattleUnitCasualties(unit);
    totalHospitalized +=
      (unit.amountHospitalized ?? 0) + (unit.amountBandaged ?? 0);
    totalImprisoned += unit.amountImprisoned;
  }

  const isSimulatorReport = 'playerRole' in report;
  const canSeeTroopDetails = troops.units[0]?.amountBefore !== null;
  const canSeeImprisonedTroops = canSeeTroopDetails && totalImprisoned > 0;

  return (
    <UnitTable tribe={troops.tribe}>
      <UnitTableTitle>
        {participantRole === 'attacker' ? t('Attacker') : t('Defender')}
      </UnitTableTitle>
      {player && village && (
        <UnitTablePlayer
          playerName={player.name}
          playerSlug={player.slug}
          tileName={village.name}
          coordinates={village.coordinates}
        />
      )}
      <UnitTableUnitIcons />

      {!canSeeTroopDetails ? (
        <UnitTableHiddenRow
          label={t('Troops')}
          troops={troopsBefore}
        />
      ) : (
        <>
          <UnitTableRow
            label={t('Initial')}
            troops={troopsBefore}
          />
          <UnitTableRow
            label={t('Casualties')}
            troops={troopsLost}
            textColor="text-red-500"
          />
          {totalHospitalized > 0 && (
            <UnitTableRow
              label={t('Hospitalized')}
              troops={troopsHospitalized}
              textColor="text-green-700"
            />
          )}
          {canSeeImprisonedTroops && (
            <UnitTableRow
              label={t('Prisoners')}
              troops={troopsImprisoned}
              textColor="text-amber-700"
            />
          )}
          <UnitTableRow
            label={t('Remaining')}
            troops={troopsAfter}
          />
          <UnitTableNoLabelContentRow>
            <div className="flex justify-end gap-4">
              <span
                className="inline-flex items-center gap-2"
                title={t('Losses')}
              >
                <Icon
                  type="troopLosses"
                  className="size-4"
                />
                {formatNumber(totalLosses)}
              </span>
              {totalHospitalized > 0 && (
                <span
                  className="inline-flex items-center gap-2"
                  title={t('Hospitalized')}
                >
                  <Icon
                    type="troopsHospitalized"
                    className="size-4"
                  />
                  {formatNumber(totalHospitalized)}
                </span>
              )}
              {canSeeImprisonedTroops && (
                <span
                  className="inline-flex items-center gap-2"
                  title={t('Prisoners')}
                >
                  <Icon
                    type="troopsImprisoned"
                    className="size-4"
                  />
                  {formatNumber(totalImprisoned)}
                </span>
              )}
            </div>
          </UnitTableNoLabelContentRow>
        </>
      )}

      {troops.hero !== null && (
        <UnitTableContentRow label={t('Hero')}>
          <div className="flex items-center gap-4">
            <Text>
              {t('Health')}: {troops.hero.healthBefore}% →{' '}
              {troops.hero.healthAfter}%{' '}
              {troops.hero.healthAfter === 0 && <span>{t('(Died)')}</span>}
            </Text>
            <Text>
              {t('Experience gained')}:{' '}
              {formatNumber(troops.hero.experienceGained)}
            </Text>
          </div>
        </UnitTableContentRow>
      )}

      {participantRole === 'attacker' && (
        <>
          <BattleInformationRow
            outcome={report.battle.outcome}
            siegeResults={report.battle.siegeResults}
          />
          {!isSimulatorReport && (
            <UnitTableLoot
              loot={loot}
              totalCarryCapacity={totalCarryCapacity}
            />
          )}
        </>
      )}
    </UnitTable>
  );
};
