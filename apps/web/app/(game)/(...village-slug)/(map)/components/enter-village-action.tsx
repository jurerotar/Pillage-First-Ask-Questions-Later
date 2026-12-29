import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useGameNavigation } from 'app/(game)/(...village-slug)/hooks/routes/use-game-navigation';
import { Text } from 'app/components/text';

type EnterVillageActionProps = {
  villageSlug: string;
};

export const EnterVillageAction = ({
  villageSlug,
}: EnterVillageActionProps) => {
  const { t } = useTranslation();
  const { getVillageBasePath } = useGameNavigation();

  return (
    <Text variant="link">
      <Link to={`${getVillageBasePath(villageSlug)}/resources`}>
        {t('Enter village')}
      </Link>
    </Text>
  );
};
