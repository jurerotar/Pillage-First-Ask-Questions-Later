import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'app/components/ui/select';
import {
  type FarmListFormValues,
  farmListFormSchema,
} from '../utils/farm-list-form-schema';

type FarmListModalProps = {
  farmList: FarmListFormValues | null;
  onSave: (values: FarmListFormValues) => void;
  onClose: () => void;
};

export const FarmListModal = ({
  farmList,
  onSave,
  onClose,
}: FarmListModalProps) => {
  const { t } = useTranslation();
  const { playerVillages } = usePlayerVillageListing();
  const { currentVillage } = useCurrentVillage();

  const form = useForm({
    resolver: zodResolver(farmListFormSchema),
    defaultValues: {
      name: farmList?.name ?? '',
      villageId: (farmList?.villageId ?? currentVillage.id).toString(),
    },
  });

  return (
    <Dialog
      open
      onOpenChange={onClose}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {farmList ? t('Edit Farm List') : t('Create Farm List')}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSave)}
            className="flex flex-col gap-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>{t('Name')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t('Enter list name')}
                      autoFocus
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="villageId"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>{t('Village')}</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t('Select a village')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {playerVillages.map((village) => (
                        <SelectItem
                          key={village.id}
                          value={village.id.toString()}
                        >
                          {village.name} ({village.coordinates.x}|
                          {village.coordinates.y})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="mt-4">
              <Button
                variant="outline"
                type="button"
                onClick={onClose}
              >
                {t('Cancel')}
              </Button>
              <Button
                type="submit"
                variant={farmList ? 'confirm' : 'default'}
              >
                {t('Save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
