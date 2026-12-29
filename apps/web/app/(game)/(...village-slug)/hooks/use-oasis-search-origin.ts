import { z } from 'zod';
import { calculateGridLayout } from '@pillage-first/utils/map';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useServer } from 'app/(game)/(...village-slug)/hooks/use-server';

export const useOasisSearchOrigin = (searchParams: URLSearchParams) => {
  const { currentVillage } = useCurrentVillage();
  const { mapSize } = useServer();
  const { halfSize } = calculateGridLayout(mapSize);
  const { coordinates } = currentVillage;
  const searchParamX = Number.parseInt(searchParams.get('x') ?? '', 10);
  const searchParamY = Number.parseInt(searchParams.get('y') ?? '', 10);

  const x = Number.isNaN(searchParamX) ? coordinates.x : searchParamX;
  const y = Number.isNaN(searchParamY) ? coordinates.y : searchParamY;

  const originSchema = z.strictObject({
    x: z.number().min(-halfSize).max(halfSize),
    y: z.number().min(-halfSize).max(halfSize),
  });

  return { origin: { x, y }, originSchema, halfSize };
};
