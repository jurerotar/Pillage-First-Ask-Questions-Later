import type { PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import type { TroopTrainingBuildingId } from '@pillage-first/types/models/building';
import { SectionContent } from 'app/(game)/(...village-slug)/components/building-layout';
import { TroopTrainingTable } from 'app/(game)/(...village-slug)/components/troop-training-table';
import { useMeetsBuildingRequirements } from 'app/(game)/(...village-slug)/hooks/current-village/use-village-building';
import { Text } from 'app/components/text';

type TroopTrainingQueueProps = {
  buildingId: TroopTrainingBuildingId;
};

export const TroopTrainingQueue = ({
  buildingId,
}: PropsWithChildren<TroopTrainingQueueProps>) => {
  const { t } = useTranslation();
  const buildingExists = useMeetsBuildingRequirements([[buildingId, 0]]);

  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);

  return (
    <SectionContent>
      <Text as="h3">{buildingName}</Text>
      {!buildingExists && (
        <span>
          {t(
            'You need to build the {{buildingName}} before you can train troops.',
            { buildingName },
          )}
        </span>
      )}
      {buildingExists && <TroopTrainingTable buildingId={buildingId} />}
    </SectionContent>
  );
};
