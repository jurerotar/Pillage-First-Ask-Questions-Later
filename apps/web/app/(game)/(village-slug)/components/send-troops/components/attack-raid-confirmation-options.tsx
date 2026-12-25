import type { ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import type { Building } from '@pillage-first/types/models/building';
import { UnitTableContentRow } from 'app/(game)/components/unit-table';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from 'app/components/ui/form';
import { RadioGroup, RadioGroupItem } from 'app/components/ui/radio-group';
import type { AttackRaidConfirmationOption } from '../hooks/use-attack-raid-troop-form';
import type { attackRaidFormSchema } from '../utils/schema';
import { CatapultTargetSelect } from './catapult-target-select';

type AttackRaidFormValues = z.infer<typeof attackRaidFormSchema>;

type AttackRaidConfirmationOptionsProps = {
  confirmationOption: AttackRaidConfirmationOption;
  catapultTargetBuildingIds: Building['id'][];
  form: UseFormReturn<AttackRaidFormValues, unknown, AttackRaidFormValues>;
};

const ScoutingTargetSelector = () => {
  const { t } = useTranslation();

  return (
    <FormField
      name="scoutingTarget"
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <RadioGroup
              onValueChange={field.onChange}
              value={field.value}
              className="flex flex-col gap-2"
            >
              <FormItem className="flex items-center gap-x-2 gap-y-0">
                <FormControl>
                  <RadioGroupItem value="defensiveStructures" />
                </FormControl>
                <FormLabel className="font-normal">
                  {t('Defensive buildings and troops')}
                </FormLabel>
              </FormItem>
              <FormItem className="flex items-center gap-x-2 gap-y-0">
                <FormControl>
                  <RadioGroupItem value="resources" />
                </FormControl>
                <FormLabel className="font-normal">
                  {t('Resources and troops')}
                </FormLabel>
              </FormItem>
            </RadioGroup>
          </FormControl>
        </FormItem>
      )}
    />
  );
};

type CatapultTargetSelectorProps = {
  catapultTargetBuildingIds: Building['id'][];
  index: 0 | 1;
};

const CatapultTargetSelector = ({
  catapultTargetBuildingIds,
  index,
}: CatapultTargetSelectorProps) => {
  const { t } = useTranslation();

  return (
    <FormField
      name={`catapultTargets.${index}`}
      render={({ field }) => (
        <FormItem className="space-y-2">
          <FormLabel>
            {index === 0 ? t('Target building') : t('Second target building')}
          </FormLabel>
          <FormControl>
            <CatapultTargetSelect
              buildingIds={catapultTargetBuildingIds}
              onValueChange={field.onChange}
              value={field.value}
            />
          </FormControl>
        </FormItem>
      )}
    />
  );
};

const HeroOasisAnimalActionSelector = () => {
  const { t } = useTranslation();

  return (
    <FormField
      name="heroOasisAnimalAction"
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <RadioGroup
              onValueChange={field.onChange}
              value={field.value}
              className="flex flex-col gap-2"
            >
              <FormItem className="flex items-center gap-x-2 gap-y-0">
                <FormControl>
                  <RadioGroupItem value="battle" />
                </FormControl>
                <FormLabel className="font-normal">
                  {t('Fight the animals')}
                </FormLabel>
              </FormItem>
              <FormItem className="flex items-center gap-x-2 gap-y-0">
                <FormControl>
                  <RadioGroupItem value="capture" />
                </FormControl>
                <FormLabel className="font-normal">
                  {t('Use equipped cages to capture animals')}
                </FormLabel>
              </FormItem>
            </RadioGroup>
          </FormControl>
        </FormItem>
      )}
    />
  );
};

export const AttackRaidConfirmationOptions = ({
  confirmationOption,
  catapultTargetBuildingIds,
  form,
}: AttackRaidConfirmationOptionsProps) => {
  const { t } = useTranslation();

  const renderRow = (label: string, controls: ReactNode) => (
    <UnitTableContentRow label={label}>
      <Form {...form}>{controls}</Form>
    </UnitTableContentRow>
  );

  switch (confirmationOption.type) {
    case 'scoutingTarget':
      return renderRow(t('Target'), <ScoutingTargetSelector />);
    case 'heroOasisAnimalAction':
      return renderRow(t('Action'), <HeroOasisAnimalActionSelector />);
    case 'catapultTargets':
      return renderRow(
        t('Target'),
        <div className="inline-flex gap-2 w-full">
          <div className="inline-flex w-full">
            <CatapultTargetSelector
              catapultTargetBuildingIds={catapultTargetBuildingIds}
              index={0}
            />
          </div>
          {confirmationOption.targetCount === 2 && (
            <div className="inline-flex w-full">
              <CatapultTargetSelector
                catapultTargetBuildingIds={catapultTargetBuildingIds}
                index={1}
              />
            </div>
          )}
        </div>,
      );
  }
};
