import { useMutation } from '@tanstack/react-query';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import type { Village } from '@pillage-first/types/models/village';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { ApiContext } from 'app/(game)/providers/api-context';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { ConfirmationDialog } from 'app/components/ui/confirmation-dialog';
import { useDialog } from 'app/hooks/use-dialog';

type AbandonVillageConfirmationProps = {
  title: string;
  villageId: Village['id'];
};

const AbandonVillageConfirmation = ({
  title,
  villageId,
}: AbandonVillageConfirmationProps) => {
  const { t } = useTranslation();
  const { apiClient } = use(ApiContext);
  const { isOpen, openModal, closeModal } = useDialog();

  const {
    mutate: abandonVillage,
    isPending,
    isSuccess,
    isError,
  } = useMutation({
    mutationFn: async () => {
      await apiClient.delete('/villages/:villageId', { path: { villageId } });
    },
  });

  return (
    <>
      <Button
        variant="destructive"
        size="fit"
        disabled={isPending}
        onClick={() => openModal()}
      >
        {t('Abandon village')}
      </Button>
      <ConfirmationDialog
        open={isOpen}
        title={title}
        description={t(
          'This only checks whether you can abandon this village. No changes will be made.',
        )}
        confirmLabel={t('Check eligibility')}
        confirmVariant="default"
        confirmDisabled={isPending}
        onClose={closeModal}
        onConfirm={() => abandonVillage()}
      />
      {isSuccess && (
        <Alert variant="info">
          {t('You can abandon this village. No changes were made.')}
        </Alert>
      )}
      {isError && (
        <Alert>
          {t('Could not verify whether you can abandon this village.')}
        </Alert>
      )}
    </>
  );
};

export const AbandonVillage = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const {
    name,
    coordinates: { x, y },
  } = currentVillage;

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Abandon village')}</Text>
        {playerVillages.length <= 1 ? (
          <Alert variant="info">
            {t(
              'You cannot abandon your only village. Found or conquer another village first.',
            )}
          </Alert>
        ) : (
          <>
            <Text>
              {t(
                'Abandoning {{name}} ({{x}} | {{y}}) permanently removes the village from the map. The tile becomes available for settlement.',
                { name, x, y },
              )}
            </Text>
            <Alert>
              {t(
                'You will lose all buildings, stored resources and troops belonging to this village. Its oases will become independent.',
              )}
            </Alert>
            <AbandonVillageConfirmation
              key={currentVillage.id}
              villageId={currentVillage.id}
              title={t('Abandon {{name}} ({{x}} | {{y}})?', { name, x, y })}
            />
          </>
        )}
      </SectionContent>
    </Section>
  );
};
