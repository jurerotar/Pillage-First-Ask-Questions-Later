import { useTranslation } from 'react-i18next';
import { Bookmark } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/bookmark';
import { CageConstructionForm } from 'app/(game)/(...village-slug)/(village)/(...building-field-id)/tabs/components/cage-construction-form';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { CageProductionTable } from 'app/(game)/(...village-slug)/components/cage-production-table';
import { useCageProductionQueue } from 'app/(game)/(...village-slug)/hooks/use-cage-production-queue';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Icon } from 'app/components/icon';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';

export const HuntersLodgeAnimalCages = () => {
  const { t } = useTranslation();
  const { batches } = useCageProductionQueue('animalCageProduction');
  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Animal cages')}</Text>}>
          <Bookmark tab="animal-cages" />
          <InformationPopover ariaLabel={t('Animal cages')}>
            <Text>
              {t(
                'Animal cages are used by your Hero to capture animals from oasis. Each cage is delivered to your hero inventory as it finishes production.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
        <Alert variant="warning">
          {t(
            'Hero inventory is not yet implemented. You will not be able to use your cages until then.',
          )}
        </Alert>
      </SectionContent>
      <SectionContent>
        <CageProductionTable
          type="animalCageProduction"
          batches={batches}
        />
      </SectionContent>
      <SectionContent>
        <div className="p-2 border border-border">
          <article className="flex flex-col gap-2 relative">
            <section>
              <SectionHeader
                title={
                  <div className="flex gap-2 items-center font-semibold">
                    <Icon
                      className="size-6 shrink-0"
                      type="trapperCapacity"
                    />
                    <Text as="h2">
                      {t('ITEMS.ANIMAL_CAGE.NAME', { count: 2 })}
                    </Text>
                  </div>
                }
              >
                <InformationPopover
                  ariaLabel={t('ITEMS.ANIMAL_CAGE.NAME', { count: 2 })}
                >
                  <Text>
                    {t(
                      'A reinforced cage designed for capturing and transporting wild animals.',
                    )}
                  </Text>
                </InformationPopover>
              </SectionHeader>
            </section>
            <CageConstructionForm type="animalCageProduction" />
          </article>
        </div>
      </SectionContent>
    </Section>
  );
};
