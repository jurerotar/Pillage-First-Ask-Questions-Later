import type { Tribe } from '@pillage-first/types/models/tribe';
import type { Troop } from '@pillage-first/types/models/troop';
import type { ModalProps } from 'app/hooks/use-dialog';

export type ReinforcementDialogData = Pick<Troop, 'tileId'>;

export type ReinforcementModalProps = ModalProps & {
  title: string;
  tribe: Tribe;
  troops: Troop[];
};
