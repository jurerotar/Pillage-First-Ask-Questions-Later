import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  Section,
  SectionContent,
} from 'app/(game)/(...village-slug)/components/building-layout';
import { AttackRaidFormContent } from 'app/(game)/(...village-slug)/features/send-troops/components/attack-raid-form-content';
import { usePreferences } from 'app/(game)/(...village-slug)/hooks/use-preferences';
import { Text } from 'app/components/text';

export const AttackRaidForm = () => {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const navigate = useNavigate();

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Attack or raid')}</Text>
      </SectionContent>
      <SectionContent>
        <AttackRaidFormContent
          onSuccess={() => {
            if (preferences.isAutomaticNavigationAfterSendUnitsEnabled) {
              navigate('..', { relative: 'path' });
            }
          }}
        />
      </SectionContent>
    </Section>
  );
};
