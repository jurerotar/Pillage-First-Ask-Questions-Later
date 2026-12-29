import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import { clsx } from 'clsx';
import { type ComponentProps, useMemo } from 'react';

type SliderProps = ComponentProps<typeof SliderPrimitive.Root<number[]>> & {
  marks?: (string | number)[];
};

export const Slider = (props: SliderProps) => {
  const {
    className,
    defaultValue,
    value,
    min = 0,
    max = 100,
    thumbAlignment = 'center',
    marks = [],
    onValueChange,
    ...rootProps
  } = props;

  const _values = useMemo(() => {
    return Array.isArray(value)
      ? value
      : Array.isArray(defaultValue)
        ? defaultValue
        : [min, max];
  }, [value, defaultValue, min, max]);

  return (
    <>
      {marks.length > 0 && (
        <span className="text-muted-foreground text-xs">{marks[0]}</span>
      )}
      <SliderPrimitive.Root
        data-slot="slider"
        defaultValue={
          defaultValue ?? (value === undefined ? [min, max] : undefined)
        }
        value={value}
        min={min}
        max={max}
        className={clsx(
          'relative flex w-full touch-none items-center non-selectable data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
          className,
        )}
        thumbAlignment={thumbAlignment}
        thumbCollisionBehavior="none"
        {...rootProps}
        onValueChange={onValueChange}
      >
        <SliderPrimitive.Control
          className={clsx(
            'relative flex w-full items-center touch-none data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
            'any-pointer-coarse:data-[orientation=horizontal]:min-h-[44px] any-pointer-coarse:data-[orientation=vertical]:min-w-[44px]',
            // Reserve half a thumb at each end without Base UI's edge ResizeObserver.
            thumbAlignment === 'center' &&
              'data-[orientation=horizontal]:mx-2 data-[orientation=vertical]:my-2',
          )}
        >
          <SliderPrimitive.Track
            data-slot="slider-track"
            className={clsx(
              'bg-muted relative grow overflow-hidden rounded-full data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5',
              // Extend the track through the margins without changing thumb travel.
              thumbAlignment === 'center' &&
                'data-[orientation=horizontal]:-mx-2 data-[orientation=vertical]:-my-2',
            )}
          >
            <SliderPrimitive.Indicator
              data-slot="slider-range"
              className={clsx(
                'bg-primary absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full',
              )}
            />
          </SliderPrimitive.Track>
          {Array.from({ length: _values.length }, (_, index) => (
            <SliderPrimitive.Thumb
              data-slot="slider-thumb"
              // biome-ignore lint/suspicious/noArrayIndexKey: It's works with steps, so it's fine
              key={index}
              index={index}
              className="border-primary bg-background ring-ring/50 block size-4 shrink-0 rounded-full border shadow-sm transition-[color,background-color,border-color] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50"
            />
          ))}
        </SliderPrimitive.Control>
      </SliderPrimitive.Root>
      {marks.length > 0 && (
        <span className="text-muted-foreground text-xs">{marks[1]}</span>
      )}
    </>
  );
};
