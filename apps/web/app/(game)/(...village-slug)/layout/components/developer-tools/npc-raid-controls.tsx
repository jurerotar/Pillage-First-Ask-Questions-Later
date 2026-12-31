import { useMutation, useQuery } from '@tanstack/react-query';
import { use, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { VillageSize } from '@pillage-first/types/models/village';
import { SectionContent } from 'app/(game)/(...village-slug)/components/building-layout';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import {
  eventsCacheKey,
  npcRaidOptionsCacheKey,
  tileTroopsCacheKey,
  troopMovementsCacheKey,
  villageTroopsCacheKey,
} from 'app/(game)/constants/query-keys';
import { ApiContext } from 'app/(game)/providers/api/api-context';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import { Label } from 'app/components/ui/label';
import { RadioGroup, RadioGroupItem } from 'app/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import { invalidateQueries } from 'app/utils/react-query';

export const NpcRaidControls = () => {
  const { t, i18n } = useTranslation();
  const { apiClient } = use(ApiContext);
  const { currentVillage } = useCurrentVillage();
  const [mode, setMode] = useState<'raid' | 'scout'>('raid');
  const scouting = mode === 'scout';
  const [size, setSize] = useState<VillageSize | null>(null);
  const {
    data: options,
    isPending,
    isError,
  } = useQuery({
    queryKey: [npcRaidOptionsCacheKey, mode],
    staleTime: 0,
    queryFn: async () =>
      (await apiClient.get('/developer/npc/raid-options', { query: { mode } }))
        .data,
  });

  const raid = useMutation({
    mutationFn: async (size: VillageSize) =>
      (
        await apiClient.post('/developer/npc/raid', {
          body: { mode, size, targetTileId: currentVillage.tileId },
        })
      ).data,
    onSuccess: ({ amount, x, y }) =>
      toast.success(
        scouting
          ? t('Sent {{amount}} scouts from ({{x}}, {{y}}).', { amount, x, y })
          : t('Raid launched from ({{x}}, {{y}}) with {{amount}} troops.', {
              x,
              y,
              amount,
            }),
      ),
    onError: () => toast.error(t('Could not launch the NPC attack.')),
    onSettled: async (_data, _error, _size, _result, context) => {
      await invalidateQueries(context, [
        [npcRaidOptionsCacheKey],
        [tileTroopsCacheKey],
        [troopMovementsCacheKey],
        [villageTroopsCacheKey],
        [eventsCacheKey],
      ]);
    },
  });

  const selected = options?.find((option) => option.size === size);
  const format = new Intl.NumberFormat(i18n.language);

  return (
    <SectionContent>
      <Text as="h3">{t('NPC attack')}</Text>
      <Text>
        {scouting
          ? t(
              'A random NPC village will send its idle scouts to check resources in {{village}}.',
              { village: currentVillage.name },
            )
          : t(
              'A random NPC village of the selected size will send all its idle troops to raid {{village}}.',
              { village: currentVillage.name },
            )}
      </Text>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="npc-raid-size">{t('Attacking village size')}</Label>
          <Select<VillageSize>
            value={selected?.size ?? null}
            onValueChange={setSize}
            disabled={!options?.length || raid.isPending}
          >
            <SelectTrigger
              id="npc-raid-size"
              className="w-fit"
            >
              <SelectValue
                placeholder={
                  isPending
                    ? t('Loading villages…')
                    : isError
                      ? t('Could not load villages.')
                      : options?.length
                        ? t('Select a village size')
                        : t('No NPC villages available')
                }
              />
            </SelectTrigger>
            <SelectContent>
              {options?.map(({ size, min, max }) => {
                const values = {
                  size: size.toUpperCase(),
                  range:
                    min === max
                      ? format.format(min)
                      : format.formatRange(min, max),
                };
                return (
                  <SelectItem
                    key={size}
                    value={size}
                  >
                    {scouting
                      ? t('{{size}} · {{range}} scouts', values)
                      : t('{{size}} · {{range}} troops', values)}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <RadioGroup
          aria-labelledby="npc-attack-type"
          className="flex shrink-0 flex-col gap-2"
          value={mode}
          onValueChange={(value) =>
            setMode(value === 'scout' ? 'scout' : 'raid')
          }
          disabled={raid.isPending}
        >
          <span
            id="npc-attack-type"
            className="text-sm font-medium leading-none"
          >
            {t('Attack type')}
          </span>
          <Label className="flex items-center gap-1">
            <RadioGroupItem value="raid" />
            {t('Raid')}
          </Label>
          <Label className="flex items-center gap-1">
            <RadioGroupItem value="scout" />
            {t('Scout')}
          </Label>
        </RadioGroup>
      </div>
      <Button
        className="w-fit"
        disabled={!selected || raid.isPending}
        onClick={() => selected && raid.mutate(selected.size)}
      >
        {scouting ? t('Scout current village') : t('Raid current village')}
      </Button>
    </SectionContent>
  );
};
