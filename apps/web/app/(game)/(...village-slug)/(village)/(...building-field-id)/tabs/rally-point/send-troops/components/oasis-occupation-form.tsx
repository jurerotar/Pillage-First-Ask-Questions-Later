import type { DefaultValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { TroopMovementConfirmationModal } from 'app/(game)/(...village-slug)/features/send-troops/components/confirmation-modal';
import { TroopSelectionForm } from 'app/(game)/(...village-slug)/features/send-troops/components/troop-selection-form';
import { useTroopMovementForm } from 'app/(game)/(...village-slug)/features/send-troops/hooks/use-troop-movement-form';
import { baseTroopFormSchema } from 'app/(game)/(...village-slug)/features/send-troops/utils/schema';
import { usePreferences } from 'app/(game)/(...village-slug)/hooks/use-preferences';
import { useTribe } from 'app/(game)/(...village-slug)/hooks/use-tribe';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';

const oasisOccupationFormSchema = baseTroopFormSchema;
type OasisOccupationFormValues = z.infer<typeof oasisOccupationFormSchema>;

const oasisOccupationDefaultValues =
  {} satisfies DefaultValues<OasisOccupationFormValues>;

export const OasisOccupationForm = () => {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const navigate = useNavigate();
  const tribe = useTribe();
  const {
    closeConfirmationStep,
    form,
    formData,
    isConfirmationStepOpen,
    onConfirm,
    onFormSubmit,
  } = useTroopMovementForm({
    schema: oasisOccupationFormSchema,
    formOptions: {
      defaultValues: oasisOccupationDefaultValues,
    },
    getMission: () => ({ type: 'troopMovementOasisOccupation' }),
    onSuccess: () => {
      if (preferences.isAutomaticNavigationAfterSendUnitsEnabled) {
        navigate('..', { relative: 'path' });
      }
    },
  });

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Occupy oasis')}</Text>
      </SectionContent>
      <SectionContent>
        <TroopSelectionForm
          form={form}
          onSubmit={onFormSubmit}
          target={{
            selector: 'coordinates',
          }}
          footer={{
            content: <Button type="submit">{t('Confirm')}</Button>,
          }}
        />
        {formData ? (
          <TroopMovementConfirmationModal
            isOpen={isConfirmationStepOpen}
            onClose={closeConfirmationStep}
            onConfirm={onConfirm}
            formData={formData}
            title={t('Occupy oasis')}
            tribe={tribe}
            backLabel={t('Back')}
          />
        ) : null}
      </SectionContent>
    </Section>
  );
};
