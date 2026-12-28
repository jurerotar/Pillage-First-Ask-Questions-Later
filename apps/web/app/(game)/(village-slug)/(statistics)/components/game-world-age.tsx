import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { Text } from 'app/components/text';
import { useIntl } from 'app/hooks/use-intl';
import { formatDuration } from 'app/utils/time';

type GameWorldAgeProps = {
  createdAt: number;
};

export const GameWorldAge = ({ createdAt }: GameWorldAgeProps) => {
  const { t } = useTranslation();
  const intl = useIntl();
  const ageInMinutes = useSyncExternalStore(subscribeToTimer, () =>
    Math.floor((getCurrentTime() - createdAt) / 60_000),
  );

  if (ageInMinutes < 1) {
    return <Text>{t('Less than a minute')}</Text>;
  }

  return (
    <Text>
      {formatDuration(ageInMinutes * 60_000, intl, {
        omitZeroSeconds: true,
        spellOutDays: true,
      })}
    </Text>
  );
};
