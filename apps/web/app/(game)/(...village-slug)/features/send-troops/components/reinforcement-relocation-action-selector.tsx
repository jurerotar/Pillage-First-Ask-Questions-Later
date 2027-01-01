import { useTranslation } from 'react-i18next';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from 'app/components/ui/form';
import { RadioGroup, RadioGroupItem } from 'app/components/ui/radio-group';
import {
  type AllowedReinforcementActions,
  defaultReinforcementActions,
  type ReinforcementAction,
} from '../utils/schema';

type ReinforcementRelocationActionSelectorProps = {
  allowedActions?: AllowedReinforcementActions;
};

export const ReinforcementRelocationActionSelector = ({
  allowedActions = defaultReinforcementActions,
}: ReinforcementRelocationActionSelectorProps) => {
  const { t } = useTranslation();

  const labels: Record<ReinforcementAction, string> = {
    reinforcement: t('Reinforcement'),
    relocation: t('Relocation'),
  };

  return (
    <FormField
      name="action"
      render={({ field }) => (
        <FormItem className="space-y-2 border-l dark:border-border pl-4">
          <FormLabel>{t('Action')}</FormLabel>
          <FormControl>
            <RadioGroup
              onValueChange={field.onChange}
              defaultValue={field.value}
              className="flex flex-col space-y-2"
            >
              {allowedActions.map((action) => (
                <FormItem
                  key={action}
                  className="flex items-center space-x-4 space-y-0"
                >
                  <FormControl>
                    <RadioGroupItem value={action} />
                  </FormControl>
                  <FormLabel className="font-normal">
                    {labels[action]}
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
