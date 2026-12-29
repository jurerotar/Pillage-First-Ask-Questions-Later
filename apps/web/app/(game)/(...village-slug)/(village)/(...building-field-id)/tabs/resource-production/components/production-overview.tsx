import { useMemo } from 'react';
import type { ResourceProductionEffectId } from '@pillage-first/types/models/effect';
import type { Village } from '@pillage-first/types/models/village';
import { BaseProductionTable } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/components/base-production-table';
import { ProductionBonusesTable } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/components/production-bonuses-table';
import { WheatConsumptionBreakdown } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/components/wheat-consumption-breakdown';
import { calculateProductionBreakdown } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/resource-production/utils/calculate-production-breakdown';
import { Section } from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useEffects } from 'app/(game)/(...village-slug)/hooks/use-effects';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';

export type ProductionTableProps = {
  mapSize: number;
  buildingFieldById: ReadonlyMap<number, Village['buildingFields'][number]>;
};

type ProductionOverviewProps = {
  effectId: ResourceProductionEffectId;
};

export const ProductionOverview = ({ effectId }: ProductionOverviewProps) => {
  const { mapSize } = useServer();
  const { currentVillage } = useCurrentVillage();
  const { effects } = useEffects(currentVillage.tileId);
  const { bonuses, production, consumption } = calculateProductionBreakdown(
    effects,
    effectId,
    currentVillage.tileId,
  );

  const buildingFieldById = useMemo(() => {
    return new Map(
      currentVillage.buildingFields.map((buildingField) => [
        buildingField.id,
        buildingField,
      ]),
    );
  }, [currentVillage]);

  return (
    <Section>
      <ProductionBonusesTable
        {...bonuses}
        mapSize={mapSize}
        buildingFieldById={buildingFieldById}
      />
      <BaseProductionTable
        {...production}
        mapSize={mapSize}
        buildingFieldById={buildingFieldById}
      />
      {effectId === 'wheatProduction' && (
        <WheatConsumptionBreakdown {...consumption} />
      )}
    </Section>
  );
};
