import { useTranslation } from 'react-i18next';
import type { ReportScope } from '@pillage-first/types/dtos/report';
import { useCurrentVillage } from 'app/(game)/(...village-slug)/hooks/current-village/use-current-village';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';

type ReportsListHeaderProps = {
  scope: ReportScope;
};

export const ReportsListHeader = ({ scope }: ReportsListHeaderProps) => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();

  if (scope === 'global') {
    return (
      <SectionHeader title={<Text as="h2">{t('All reports')}</Text>}>
        <InformationPopover ariaLabel={t('All reports')}>
          <Text>
            {t(
              'This is a categorized view of in-game reports. You can toggle different types of reports by using report filters above.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
    );
  }

  if (scope === 'unread') {
    return (
      <SectionHeader title={<Text as="h2">{t('Unread reports')}</Text>}>
        <InformationPopover ariaLabel={t('Unread reports')}>
          <Text>
            {t(
              'This is a categorized view of unread reports. You can toggle different types of reports by using report filters above.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
    );
  }

  if (scope === 'archived') {
    return (
      <SectionHeader title={<Text as="h2">{t('Archived reports')}</Text>}>
        <InformationPopover ariaLabel={t('Archived reports')}>
          <Text>
            {t(
              'This is a categorized view of archived reports. These reports are not deleted once a limit is reached and you can have an unlimited amount of them. You can toggle different types of reports by using report filters above.',
            )}
          </Text>
        </InformationPopover>
      </SectionHeader>
    );
  }

  return (
    <SectionHeader
      title={
        <Text as="h2">
          {t('Reports in {{villageName}}', {
            villageName: currentVillage.name,
          })}
        </Text>
      }
    >
      <InformationPopover
        ariaLabel={t('Reports in {{villageName}}', {
          villageName: currentVillage.name,
        })}
      >
        <Text>
          {t(
            'This is a categorized view of in-game reports from {{villageName}}. You can toggle different types of reports by using report filters above.',
            { villageName: currentVillage.name },
          )}
        </Text>
      </InformationPopover>
    </SectionHeader>
  );
};
