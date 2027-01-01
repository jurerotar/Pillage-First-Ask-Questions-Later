import { clsx } from 'clsx';
import type { HTMLAttributes } from 'react';
import { useCountdown } from 'app/(game)/(...village-slug)/hooks/use-countdown';
import { useIntl } from 'app/hooks/use-intl';
import { formatDuration } from 'app/utils/time';

type CountdownProps = {
  endsAt: number;
} & HTMLAttributes<HTMLElement>;

export const Countdown = ({ endsAt, className, ...rest }: CountdownProps) => {
  const intl = useIntl();
  const currentTime = useCountdown();

  const remainingTime = Math.max(0, endsAt - currentTime);
  const formattedTime = formatDuration(remainingTime, intl);

  return (
    <span
      className={clsx('tabular-nums transition-colors', className)}
      {...rest}
    >
      {formattedTime}
    </span>
  );
};
