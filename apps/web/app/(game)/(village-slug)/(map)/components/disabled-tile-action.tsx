import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';

type DisabledTileActionProps = {
  label: string;
  reasons: string[];
};

export const DisabledTileAction = ({
  label,
  reasons,
}: DisabledTileActionProps) => (
  <Popover>
    <PopoverTrigger
      openOnHover
      aria-disabled="true"
      className="w-fit cursor-help text-base font-medium text-muted-foreground underline decoration-dotted underline-offset-4"
    >
      {label}
    </PopoverTrigger>
    <PopoverContent
      side="top"
      align="start"
      sideOffset={6}
      className="dark max-w-[min(18rem,90vw)] rounded-lg border-0 bg-popover px-3 py-2 text-left text-sm leading-5 text-popover-foreground"
    >
      <ul
        className={reasons.length > 1 ? 'list-disc space-y-1 pl-4' : undefined}
      >
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </PopoverContent>
  </Popover>
);
