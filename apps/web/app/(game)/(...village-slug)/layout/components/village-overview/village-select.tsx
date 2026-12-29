import { useTranslation } from 'react-i18next';
import { parseResourcesFromRFC } from '@pillage-first/utils/map';
import { Resources } from 'app/(game)/(...village-slug)/components/resources';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { useVillageSwitchNavigation } from 'app/(game)/(...village-slug)/hooks/routes/use-village-switch-navigation';
import { usePlayerVillageListing } from 'app/(game)/(...village-slug)/hooks/use-player-village-listing';
import { Text } from 'app/components/text';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from 'app/components/ui/dropdown-menu';

export const VillageSelect = () => {
  const { t } = useTranslation();
  const { navigateToVillage } = useVillageSwitchNavigation();
  const { playerVillages } = usePlayerVillageListing();
  const { currentVillage } = useCurrentVillage();
  const { x: currentVillageX, y: currentVillageY } = currentVillage.coordinates;
  const currentVillageLabel = `${currentVillage.name} (${currentVillageX}|${currentVillageY})`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={t('Village select')}
        aria-label={t('Village select')}
        className="flex flex-1"
      >
        <span className="truncate">{currentVillageLabel}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup value={currentVillage.slug}>
          {playerVillages.map(
            ({ slug, name, id, coordinates, resourceFieldComposition }) => {
              const { x, y } = coordinates;
              const formattedId = `${x}|${y}`;
              const resources = parseResourcesFromRFC(resourceFieldComposition);
              const textValue = `${name} (${formattedId}) | ${resources.join('-')}`;

              return (
                <DropdownMenuRadioItem
                  key={id}
                  closeOnClick
                  label={textValue}
                  value={slug}
                  onClick={() => {
                    void navigateToVillage(slug);
                  }}
                >
                  <Text
                    as="span"
                    className="flex min-w-0 flex-col gap-0.5 text-xs sm:text-sm"
                  >
                    <span className="truncate font-medium">
                      {name} ({formattedId})
                    </span>
                    <span className="inline-flex gap-2 text-muted-foreground">
                      <Resources
                        iconClassName="size-3.5"
                        resources={resources}
                      />
                    </span>
                  </Text>
                </DropdownMenuRadioItem>
              );
            },
          )}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
