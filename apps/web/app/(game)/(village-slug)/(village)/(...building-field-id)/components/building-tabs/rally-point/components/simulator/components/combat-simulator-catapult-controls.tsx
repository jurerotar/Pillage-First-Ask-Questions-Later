import { use, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { getUnitByTribeAndTier } from '@pillage-first/game-assets/utils/units';
import type { CatapultTarget } from '@pillage-first/types/models/game-event';
import {
  getCatapultTargetBuildingIds,
  getCatapultTargetCount,
} from '@pillage-first/utils/game/combat';
import { CatapultTargetSelect } from 'app/(game)/(village-slug)/components/send-troops/components/catapult-target-select';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { CombatSimulatorContext } from '../providers/combat-simulator-context';
import { LevelInputPopover } from './level-input-popover';

const assumedRallyPointLevel = 20;

export const CombatSimulatorCatapultControls = () => {
  const { t } = useTranslation();
  const { state } = use(CombatSimulatorContext)!;
  const [targets, setTargets] = useState<[CatapultTarget, CatapultTarget | '']>(
    ['random', ''],
  );
  const [levels, setLevels] = useState<[number, number]>([1, 1]);

  const catapult = getUnitByTribeAndTier(
    state.attacker.tribe,
    'siege-catapult',
  );
  const catapultCount =
    state.attacker.troops.find(({ unitId }) => unitId === catapult.id)
      ?.amount ?? 0;

  if (
    state.combatMode === 'raid' ||
    state.defender.tribe === 'nature' ||
    catapultCount === 0
  ) {
    return null;
  }

  const targetOptions = getCatapultTargetBuildingIds(
    assumedRallyPointLevel,
    state.defender.tribe,
  );
  const canSplit =
    getCatapultTargetCount(assumedRallyPointLevel, catapultCount) === 2;
  const title = t('Catapult targets');
  const levelLabel = t('Level');

  return (
    <Popover>
      <PopoverTrigger
        aria-label={title}
        data-tooltip-content={title}
        data-tooltip-id="general-tooltip"
        render={
          <Button
            size="icon"
            variant="outline"
          />
        }
      >
        <Icon
          type={unitIdToUnitIconMapper(catapult.id)}
          className="size-5"
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={title}
        className="flex w-fit max-w-[calc(100vw-2rem)] flex-col gap-3 p-3"
      >
        <div className="flex flex-col gap-3">
          {(['first', 'second'] as const)
            .slice(0, canSplit ? 2 : 1)
            .map((slot, index) => {
              const selection = targets[index];
              const canSelect =
                selection === 'random' ||
                targetOptions.some((id) => id === selection);
              const value = canSelect ? selection : index === 0 ? 'random' : '';
              const labelId = `simulator-catapult-${slot}-target-label`;
              const levelId = `simulator-catapult-${slot}-target-level`;
              const label =
                index === 0 ? t('First target') : t('Second target');
              const maxLevel =
                value && value !== 'random'
                  ? getBuildingDefinition(value).maxLevel
                  : 20;

              return (
                <div
                  key={slot}
                  className="flex min-w-0 items-end gap-2"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span id={labelId}>{label}</span>
                    <CatapultTargetSelect
                      aria-labelledby={labelId}
                      className="w-fit"
                      buildingIds={targetOptions}
                      allowEmpty={index === 1}
                      value={value}
                      onValueChange={(target) => {
                        setTargets(([first, second]) =>
                          index === 0
                            ? [target || 'random', second]
                            : [first, target],
                        );
                      }}
                    />
                  </div>
                  {value && (
                    <div className="flex shrink-0 flex-col gap-1">
                      <label htmlFor={levelId}>{levelLabel}</label>
                      <LevelInputPopover
                        id={levelId}
                        label={`${label} — ${levelLabel}`}
                        title={levelLabel}
                        min={1}
                        max={maxLevel}
                        value={Math.min(levels[index], maxLevel)}
                        onValueChange={(nextLevel) => {
                          const level = Math.max(
                            1,
                            Math.min(maxLevel, Math.trunc(nextLevel) || 1),
                          );

                          setLevels(([first, second]) =>
                            index === 0 ? [level, second] : [first, level],
                          );
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
        </div>
        {state.attacker.village.breweryLevel > 0 && (
          <p className="text-sm">
            {t(
              'An active Brewery celebration makes catapults hit random targets.',
            )}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
};
