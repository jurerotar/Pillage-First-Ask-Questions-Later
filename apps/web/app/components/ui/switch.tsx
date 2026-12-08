import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { switchVariants } from 'app/components/ui/cvas/switch-cva';

type SwitchProps = ComponentProps<typeof SwitchPrimitive.Root> &
  VariantProps<typeof switchVariants>;

export const Switch = ({ className, variant, ...props }: SwitchProps) => {
  return (
    <SwitchPrimitive.Root
      render={<button type="button" />}
      nativeButton
      data-slot="switch"
      className={switchVariants({ variant, className })}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-background pointer-events-none block size-4 rounded-full ring-0 transition-[background-color,translate] data-checked:translate-x-[calc(100%-2px)] data-unchecked:translate-x-0"
      />
    </SwitchPrimitive.Root>
  );
};
