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
  const [size, setSize] = useState<VillageSize | null>(null);
  const {
    data: options,
    isPending,
    isError,
  } = useQuery({
    queryKey: [npcRaidOptionsCacheKey],
    staleTime: 0,
    queryFn: async () =>
      (await apiClient.get('/developer/npc/raid-options')).data,
  });

  const raid = useMutation({
    mutationFn: async (size: VillageSize) =>
      (
        await apiClient.post('/developer/npc/raid', {
          body: { size, targetTileId: currentVillage.tileId },
        })
      ).data,
    onSuccess: ({ amount, x, y }) =>
      toast.success(
        t('Raid launched from ({{x}}, {{y}}) with {{amount}} troops.', {
          x,
          y,
          amount,
        }),
      ),
    onError: () => toast.error(t('Could not launch the NPC raid.')),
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
      <Text as="h3">{t('NPC raid')}</Text>
      <Text>
        {t(
          'A random NPC village of the selected size will send all its idle troops to raid {{village}}.',
          { village: currentVillage.name },
        )}
      </Text>
      <Label htmlFor="npc-raid-size">{t('Attacking village size')}</Label>
      <Select<VillageSize>
        value={selected?.size ?? null}
        onValueChange={setSize}
        disabled={!options?.length || raid.isPending}
      >
        <SelectTrigger
          id="npc-raid-size"
          className="w-full"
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
          {options?.map(({ size, min, max }) => (
            <SelectItem
              key={size}
              value={size}
            >
              {t('{{size}} · {{range}} troops', {
                size: size.toUpperCase(),
                range:
                  min === max
                    ? format.format(min)
                    : format.formatRange(min, max),
              })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        disabled={!selected || raid.isPending}
        onClick={() => selected && raid.mutate(selected.size)}
      >
        {t('Raid current village')}
      </Button>
    </SectionContent>
  );
};
