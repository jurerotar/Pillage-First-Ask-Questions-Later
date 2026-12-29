import type {
  OasisTile,
  OccupiableTile,
  OccupiedOccupiableTile,
  Tile,
} from '@pillage-first/types/models/tile';

export type TileModalProps = {
  tile: Tile;
};

export type TileModalActionsProps = {
  onCenterMap: (coordinates: Tile['coordinates']) => void;
  onAttackOrRaid: (tile: OccupiedOccupiableTile | OasisTile) => void;
  onFoundNewVillage: (tile: OccupiableTile) => void;
  onReinforceVillage: (tile: OccupiedOccupiableTile | OasisTile) => void;
  onSendResources: (tile: OccupiedOccupiableTile) => void;
};
