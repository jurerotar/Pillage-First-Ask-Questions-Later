import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { ReputationLevel } from '@pillage-first/types/models/reputation';
import styles from './reputation-badge.module.scss';

type ReputationBadgeProps = {
  reputationLevel: ReputationLevel;
};

export const ReputationBadge = ({ reputationLevel }: ReputationBadgeProps) => {
  const { t } = useTranslation();

  return (
    <span className="inline-flex items-center gap-1.5 align-middle whitespace-nowrap">
      <span
        aria-hidden="true"
        className={clsx(
          'size-2.5 shrink-0 rounded-full ring-1 ring-black/10',
          styles[reputationLevel],
        )}
      />
      {t(`REPUTATIONS.${reputationLevel.toUpperCase()}`)}
    </span>
  );
};
