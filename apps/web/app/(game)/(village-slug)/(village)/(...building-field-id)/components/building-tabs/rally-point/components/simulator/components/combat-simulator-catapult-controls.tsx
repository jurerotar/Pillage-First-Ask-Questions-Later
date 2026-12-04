import { use, useState } from 'react';
import { useTranslation } from 'react-i18next';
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

export const CombatSimulatorCatapultControls = () => {
  const { t } = useTranslation();
  const { state } = use(CombatSimulatorContext)!;
  const [rallyPointLevel, setRallyPointLevel] = useState(1);
  const [targets, setTargets] = useState<[CatapultTarget, CatapultTarget | '']>(
    ['random', ''],
  );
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
    rallyPointLevel,
    state.defender.tribe,
  );
  const canSplit = getCatapultTargetCount(rallyPointLevel, catapultCount) === 2;
  const title = t('Catapult targets');
  const rallyPointLevelLabel = t('Rally Point level');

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
        className="flex w-72 flex-col gap-3 p-3"
      >
        <label
          className="flex items-center justify-between gap-2"
          htmlFor="simulator-catapult-rally-point"
        >
          {rallyPointLevelLabel}
          <LevelInputPopover
            id="simulator-catapult-rally-point"
            label={rallyPointLevelLabel}
            min={1}
            value={rallyPointLevel}
            onValueChange={(value) => {
              setRallyPointLevel(
                Math.max(1, Math.min(20, Math.trunc(value) || 1)),
              );
            }}
          />
        </label>
        <div className="flex gap-2">
          {(['first', 'second'] as const)
            .slice(0, canSplit ? 2 : 1)
            .map((slot, index) => {
              const selection = targets[index];
              const canSelect =
                selection === 'random' ||
                targetOptions.some((id) => id === selection);
              const value = canSelect ? selection : index === 0 ? 'random' : '';
              const labelId = `simulator-catapult-${slot}-target-label`;

              return (
                <div
                  key={slot}
                  className="flex min-w-0 flex-1 flex-col gap-1"
                >
                  <span id={labelId}>
                    {index === 0 ? t('First target') : t('Second target')}
                  </span>
                  <CatapultTargetSelect
                    aria-labelledby={labelId}
                    className="w-full"
                    buildingIds={targetOptions}
                    excludedTarget={
                      canSplit ? targets[index === 0 ? 1 : 0] : undefined
                    }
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
