import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { heroItemSchema } from '@pillage-first/types/models/hero-item';

export const getArtifactsAroundVillageRowSchema = z.strictObject({
  item_id: heroItemSchema.shape.id,
  x: coordinatesSchema.shape.x,
  y: coordinatesSchema.shape.y,
  vx: coordinatesSchema.shape.x,
  vy: coordinatesSchema.shape.y,
});
