import { createContext } from 'react';

/** The whole map, then two zoom levels. Tiles are twice as big on the last one. */
export const MAGNIFICATION_LEVELS = [1, 2, 4];

export type MapProviderValues = {
  magnification: number;
  increaseMagnification: () => void;
  decreaseMagnification: () => void;
  tileSize: number;
  gridSize: number;
  MAX_MAGNIFICATION: number;
  MIN_MAGNIFICATION: number;
};

export const MapContext = createContext<MapProviderValues>(
  {} as MapProviderValues,
);
