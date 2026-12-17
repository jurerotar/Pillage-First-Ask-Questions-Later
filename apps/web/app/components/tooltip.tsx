import { clsx } from 'clsx';
import {
  Tooltip as ReactTooltip,
  type ITooltip as ReactTooltipProps,
} from 'react-tooltip';

export const Tooltip = (props: ReactTooltipProps) => {
  const { className, ...rest } = props;

  return (
    <ReactTooltip
      opacity={1}
      className={clsx(
        'dark bg-popover! text-popover-foreground! z-20! rounded-lg! px-2! py-1!',
        className,
      )}
      {...rest}
    />
  );
};
