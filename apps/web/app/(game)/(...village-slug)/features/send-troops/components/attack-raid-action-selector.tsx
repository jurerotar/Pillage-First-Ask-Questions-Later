import { useTranslation } from 'react-i18next';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from 'app/components/ui/form';
import { RadioGroup, RadioGroupItem } from 'app/components/ui/radio-group';
import type { AllowedBattleTypes, BattleType } from '../utils/attack-raid-form';

type AttackRaidActionSelectorProps = {
  allowedBattleTypes: AllowedBattleTypes;
};

export const AttackRaidActionSelector = ({
  allowedBattleTypes,
}: AttackRaidActionSelectorProps) => {
  const { t } = useTranslation();

  const labels: Record<BattleType, string> = {
    troopMovementAttack: t('Attack'),
    troopMovementRaid: t('Raid'),
  };

  return (
    <FormField
      name="type"
      render={({ field }) => (
        <FormItem className="space-y-2 border-l dark:border-border pl-4">
          <FormLabel>{t('Action')}</FormLabel>
          <FormControl>
            <RadioGroup
              onValueChange={field.onChange}
              defaultValue={field.value}
              className="flex flex-col space-y-2"
            >
              {allowedBattleTypes.map((battleType) => (
                <FormItem
                  key={battleType}
                  className="flex items-center space-x-4 space-y-0"
                >
                  <FormControl>
                    <RadioGroupItem value={battleType} />
                  </FormControl>
                  <FormLabel className="font-normal">
                    {labels[battleType]}
                  </FormLabel>
                </FormItem>
              ))}
            </RadioGroup>
          </FormControl>
        </FormItem>
      )}
    />
  );
};
