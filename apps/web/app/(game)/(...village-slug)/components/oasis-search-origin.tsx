import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import type { Coordinates } from '@pillage-first/types/models/coordinates';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';

type OasisSearchOriginProps = {
  halfSize: number;
};

export const OasisSearchOrigin = ({ halfSize }: OasisSearchOriginProps) => {
  const { t } = useTranslation();
  const form = useFormContext<{ origin: Coordinates }>();
  const [, setSearchParams] = useSearchParams();

  return (
    <div className="flex gap-4 items-end">
      {(['x', 'y'] as const).map((axis) => (
        <FormField
          key={axis}
          control={form.control}
          name={`origin.${axis}`}
          render={({ field }) => (
            <FormItem className="flex flex-col gap-2">
              <FormLabel>
                {axis === 'x'
                  ? t('Start position (x)')
                  : t('Start position (y)')}
              </FormLabel>
              <FormControl>
                <Input
                  className="max-w-20"
                  type="number"
                  min={-halfSize}
                  max={halfSize}
                  {...form.register(field.name, {
                    valueAsNumber: true,
                  })}
                  onChange={(event) => {
                    field.onChange(event);
                    setSearchParams(
                      (prev) => {
                        prev.set(axis, event.target.value);
                        return prev;
                      },
                      { replace: true },
                    );
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
      ))}
    </div>
  );
};
