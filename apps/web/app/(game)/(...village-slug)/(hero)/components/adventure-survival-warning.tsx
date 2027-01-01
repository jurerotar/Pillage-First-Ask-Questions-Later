import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { calculateAdventureHealthLoss } from '@pillage-first/game-assets/utils/adventures';
import { calculateHeroHealthAt } from '@pillage-first/game-assets/utils/hero';
import { useHero } from 'app/(game)/(...village-slug)/hooks/hero/use-hero';
import { getCurrentTime, subscribeToTimer } from 'app/(game)/utils/timer';
import { Alert } from 'app/components/ui/alert';

type AdventureSurvivalWarningProps = {
  duration: number;
};

export const AdventureSurvivalWarning = ({
  duration,
}: AdventureSurvivalWarningProps) => {
  const { t } = useTranslation();
  const { hero } = useHero();
  const { health, damageReduction } = hero.stats;

  const healthOnArrival = useSyncExternalStore(subscribeToTimer, () =>
    calculateHeroHealthAt(
      health,
      hero.nextHealthRegenerationAt,
      hero.healthRegenerationInterval,
      getCurrentTime() + duration,
    ),
  );

  if (healthOnArrival > calculateAdventureHealthLoss(damageReduction)) {
    return null;
  }

  return (
    <Alert variant="warning">
      {t(
        'Your hero will die on this adventure. Wait for more health or equip protective gear.',
      )}
    </Alert>
  );
};
