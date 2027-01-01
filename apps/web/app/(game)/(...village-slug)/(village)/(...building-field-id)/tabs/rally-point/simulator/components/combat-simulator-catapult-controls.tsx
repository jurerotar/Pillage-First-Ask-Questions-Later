import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import { CatapultTargetSelect } from 'app/(game)/(...village-slug)/features/send-troops/components/catapult-target-select';
import { Icon } from 'app/components/icon';
import { unitIdToUnitIconMapper } from 'app/components/icons/icons';
import { Button } from 'app/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { CombatSimulatorContext } from '../providers/combat-simulator-context';
import { getSimulatorCatapultSetup } from '../utils/combat-simulator-form';
import { LevelInputPopover } from './level-input-popover';

export const CombatSimulatorCatapultControls = () => {
  const { t } = useTranslation();
  const { state, setCatapultTarget, setCatapultTargetLevel } = use(
    CombatSimulatorContext,
  )!;
  const { catapult, targets, targetCount, targetOptions } =
    getSimulatorCatapultSetup(state);

  if (targetCount === 0) {
    return null;
  }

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
          {([0, 1] as const).slice(0, targetCount).map((index) => {
            const slot = index === 0 ? 'first' : 'second';
            const target = targets[index];
            const value = target?.buildingId ?? '';
            const labelId = `simulator-catapult-${slot}-target-label`;
            const levelId = `simulator-catapult-${slot}-target-level`;
            const label = index === 0 ? t('First target') : t('Second target');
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
                    onValueChange={(buildingId) => {
                      if (index === 1) {
                        setCatapultTarget(1, buildingId || null);
                      } else if (buildingId) {
                        setCatapultTarget(0, buildingId);
                      }
                    }}
                  />
                </div>
                {target && (
                  <div className="flex shrink-0 flex-col gap-1">
                    <label htmlFor={levelId}>{levelLabel}</label>
                    <LevelInputPopover
                      id={levelId}
                      label={`${label} — ${levelLabel}`}
                      title={levelLabel}
                      min={1}
                      max={maxLevel}
                      value={target.level}
                      onValueChange={(nextLevel) => {
                        const level = Math.max(
                          1,
                          Math.min(maxLevel, Math.trunc(nextLevel) || 1),
                        );

                        setCatapultTargetLevel(target.buildingId, level);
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
