import { clsx } from 'clsx';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  type MapMarker,
  mapMarkerColorPresets,
} from '@pillage-first/types/models/map-marker';
import type { Tile } from '@pillage-first/types/models/tile';
import { Icon } from 'app/components/icon';
import { Button } from 'app/components/ui/button';
import { Input } from 'app/components/ui/input';
import { Label } from 'app/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from 'app/components/ui/toggle-group';
import type { TileModalProps } from './tile-modal-props';

export type TileModalMarkerProps = {
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  createMapMarker: (args: {
    tileId: number;
    description: string;
    color: MapMarker['color'];
    icon: MapMarker['icon'];
  }) => void;
  deleteMapMarker: (args: { tileId: number }) => void;
};

type MapMarkerFormValues = {
  description: string;
  color: MapMarker['color'];
  icon: MapMarker['icon'];
};

export const TileModalMarker = ({
  tile,
  mapMarkersByTileId,
  createMapMarker,
  deleteMapMarker,
}: TileModalProps & TileModalMarkerProps) => {
  const { t } = useTranslation();
  const marker = mapMarkersByTileId.get(tile.id);
  const form = useForm<MapMarkerFormValues>({
    defaultValues: {
      description: '',
      color: '#ffffff',
      icon: 'mapMarker',
    },
  });

  const color = form.watch('color');
  const icon = form.watch('icon');

  const iconOptions = [
    { icon: 'mapMarker', label: t('Flag') },
    { icon: 'mapMarkerAttack', label: t('Attack') },
    { icon: 'mapMarkerDefence', label: t('Defence') },
    { icon: 'mapMarkerSettlement', label: t('Settlement') },
    { icon: 'mapMarkerDanger', label: t('Danger') },
    { icon: 'mapMarkerTreasure', label: t('Treasure') },
  ] satisfies { icon: MapMarker['icon']; label: string }[];

  useEffect(() => {
    if (!marker) {
      form.reset();
      return;
    }

    form.reset(
      {
        description: marker.description,
        color: marker.color,
        icon: marker.icon,
      },
      { keepDefaultValues: true },
    );
  }, [form, marker]);

  const onSubmit = form.handleSubmit(({ description, color, icon }) => {
    createMapMarker({
      tileId: tile.id,
      description: description.trim(),
      color,
      icon,
    });
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={onSubmit}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('Icon')}</legend>
        <ToggleGroup
          variant="outline"
          size="sm"
          value={[icon]}
          aria-label={t('Icon')}
          className="flex-wrap"
          onValueChange={([value]) => {
            const option = iconOptions.find((option) => option.icon === value);
            if (option) {
              form.setValue('icon', option.icon, { shouldDirty: true });
            }
          }}
        >
          {iconOptions.map((option) => (
            <ToggleGroupItem
              key={option.icon}
              value={option.icon}
              aria-label={option.label}
              data-tooltip-id="general-tooltip"
              data-tooltip-content={option.label}
            >
              <Icon
                type={option.icon}
                className="grayscale"
                shouldShowTooltip={false}
              />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t('Color')}</span>
        <div className="flex flex-wrap gap-2">
          {mapMarkerColorPresets.map((markerColor) => (
            <button
              aria-pressed={color === markerColor}
              aria-label={t('{{color}} marker', {
                color: markerColor,
              })}
              className={clsx(
                'size-8 rounded-full border border-border outline-none transition-all focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                color === markerColor && 'ring-2 ring-ring ring-offset-2',
              )}
              key={markerColor}
              onClick={() =>
                form.setValue('color', markerColor, {
                  shouldDirty: true,
                })
              }
              style={{ backgroundColor: markerColor }}
              type="button"
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`map-marker-description-${tile.id}`}>
          {t('Description')}
        </Label>
        <Input
          id={`map-marker-description-${tile.id}`}
          maxLength={120}
          placeholder={t('Map marker description')}
          {...form.register('description')}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          className="w-fit"
          type="submit"
        >
          {marker ? t('Update map marker') : t('Create map marker')}
        </Button>
        {marker && (
          <Button
            onClick={() => {
              deleteMapMarker({ tileId: tile.id });
            }}
            type="button"
            variant="destructive"
          >
            {t('Delete')}
          </Button>
        )}
      </div>
    </form>
  );
};

type TileModalMarkerDescriptionProps = {
  mapMarkersByTileId: ReadonlyMap<MapMarker['tileId'], MapMarker>;
  tile: Tile;
};

export const TileModalMarkerDescription = ({
  mapMarkersByTileId,
  tile,
}: TileModalMarkerDescriptionProps) => {
  const marker = mapMarkersByTileId.get(tile.id);

  if (!marker?.description) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex items-center gap-1 font-medium">
        <Icon
          className="size-4"
          shouldShowTooltip={false}
          style={{ color: marker.color }}
          type={marker.icon}
        />
        <span className="text-muted-foreground">{marker.description}</span>
      </span>
    </div>
  );
};
