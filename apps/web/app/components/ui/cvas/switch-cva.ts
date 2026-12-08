import { cva } from 'class-variance-authority';

export const switchVariants = cva(
  'peer focus-visible:border-ring focus-visible:ring-ring/50 inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-[background-color,border-color] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        default: [
          'data-checked:bg-green-500 data-unchecked:bg-input dark:data-unchecked:bg-input/80',
          'dark:data-unchecked:[&>[data-slot=switch-thumb]]:bg-foreground dark:data-checked:[&>[data-slot=switch-thumb]]:bg-primary-foreground',
        ],
        neutral:
          'bg-input dark:bg-input/80 dark:[&>[data-slot=switch-thumb]]:bg-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);
