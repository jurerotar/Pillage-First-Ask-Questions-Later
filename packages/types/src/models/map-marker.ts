import { z } from 'zod';
import { tileIdSchema } from './tile';

export const mapMarkerIconSchema = z.enum([
  'mapMarker',
  'mapMarkerAttack',
  'mapMarkerDefence',
  'mapMarkerScout',
  'mapMarkerResources',
  'mapMarkerSettlement',
  'mapMarkerDanger',
  'mapMarkerTreasure',
]);

export const mapMarkerColorPresets = [
  '#ffffff',
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#ca8a04',
  '#9333ea',
] as const;

export const mapMarkerSchema = z.strictObject({
  icon: mapMarkerIconSchema,
  tileId: tileIdSchema,
  description: z.string(),
  color: z.string().regex(/^#[\dA-Fa-f]{6}$/u, 'Expected a hex color value'),
});

export type MapMarkerColor = MapMarker['color'];
export type MapMarker = z.infer<typeof mapMarkerSchema>;
