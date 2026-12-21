import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { GiVisoredHelm } from 'react-icons/gi';
import { sortTroops } from '@pillage-first/game-assets/utils/troops';
import { useUnitImprovement } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/components/hooks/use-unit-improvement';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroLoadout } from 'app/(game)/(village-slug)/hooks/use-hero-loadout';
import { useTribe } from 'app/(game)/(village-slug)/hooks/use-tribe';
import { useVillageTroops } from 'app/(game)/(village-slug)/hooks/use-village-troops';
import { Button } from 'app/components/ui/button';
import { CombatSimulatorContext } from '../providers/combat-simulator-context';
import { getSimulatorHeroFormValues } from '../utils/combat-simulator-form';

export const CombatSimulatorLoadTroopsButton = () => {
  const { t } = useTranslation();
  const tribe = useTribe();
  const { hero } = useHero();
  const { heroLoadout } = useHeroLoadout();
  const { getDeployableTroops } = useVillageTroops();
  const { unitImprovements } = useUnitImprovement();
  const {
    state,
    setAttackerTribe,
    setAttackerTroops,
    setAttackerHeroStats,
    setDefenderTribe,
    setDefenderTroops,
    setDefenderHeroStats,
  } = use(CombatSimulatorContext)!;

  const loadTroops = () => {
    const levelByUnitId = new Map(
      unitImprovements.map(({ unitId, level }) => [unitId, level]),
    );

    const troops = sortTroops(tribe, getDeployableTroops()).map((troop) => ({
      ...troop,
      smithyImprovementLevel: levelByUnitId.get(troop.unitId) ?? 0,
    }));

    const heroStats = getSimulatorHeroFormValues(
      hero.stats.health,
      hero.selectableAttributes,
      heroLoadout,
    );

    if (state.playerRole === 'attacker') {
      if (state.attacker.tribe !== tribe) {
        setAttackerTribe(tribe);
      }
      setAttackerTroops(troops);
      setAttackerHeroStats(heroStats);
    } else {
      if (state.defender.tribe !== tribe) {
        setDefenderTribe(tribe);
      }
      setDefenderTroops(troops);
      setDefenderHeroStats(heroStats);
    }
  };

  const label = t('Load my troops');

  return (
    <Button
      aria-label={label}
      className="text-foreground"
      data-tooltip-content={label}
      data-tooltip-id="general-tooltip"
      variant="outline"
      size="icon"
      onClick={loadTroops}
    >
      <GiVisoredHelm aria-hidden />
    </Button>
  );
};
