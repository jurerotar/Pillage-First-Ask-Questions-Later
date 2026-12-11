import { useTranslation } from 'react-i18next';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import {
  setGameNotificationEnabled,
  useGameNotificationEnabled,
} from 'app/(game)/hooks/use-game-notification-preferences';
import {
  requestNotificationPermission,
  useNotificationPermission,
} from 'app/(game)/hooks/use-notification-permission';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import { Switch } from 'app/components/ui/switch';

export const NotificationPreferences = () => {
  const { t } = useTranslation();
  const notificationPermission = useNotificationPermission();
  const browserNotificationsEnabled = useGameNotificationEnabled('browser');
  const gameToastsEnabled = useGameNotificationEnabled('toast');

  return (
    <Section>
      <SectionContent>
        <Text as="h2">{t('Notifications')}</Text>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="game-toasts"
              className="text-sm font-semibold"
            >
              {t('In-game toasts')}
            </label>
            <span className="text-sm text-muted-foreground">
              {t('Show toast popups while playing.')}
            </span>
          </div>
          <Switch
            id="game-toasts"
            checked={gameToastsEnabled}
            onCheckedChange={(enabled) =>
              setGameNotificationEnabled('toast', enabled)
            }
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="browser-notifications"
              className="text-sm font-semibold"
            >
              {t('Browser notifications')}
            </label>
            <span className="text-sm text-muted-foreground">
              {t(
                'Allow browser alerts when the game tab is in the background.',
              )}
            </span>
          </div>
          <Switch
            id="browser-notifications"
            checked={browserNotificationsEnabled}
            onCheckedChange={(enabled) =>
              setGameNotificationEnabled('browser', enabled)
            }
          />
        </div>
        {browserNotificationsEnabled &&
          notificationPermission === 'not-available' && (
            <Alert variant="error">
              {t('Notifications are not available on your device.')}
            </Alert>
          )}
        {browserNotificationsEnabled && notificationPermission === 'denied' && (
          <>
            <Alert variant="error">
              {t(
                "You've blocked notifications for this site. To receive alerts, you'll need to re-enable them in your browser settings.",
              )}
            </Alert>
            <ul className="flex flex-col gap-4 mt-4">
              <li>
                <Text>
                  <b>Chrome/Edge/Vivaldi/Brave: </b>
                  {t(
                    'Click the padlock icon in the address bar > Site settings > Set Notifications to "Allow", or manually visit: ',
                  )}
                  <span className="flex overflow-x-scroll scrollbar-hidden">
                    <code>chrome://settings/content/notifications</code>
                  </span>
                </Text>
              </li>
              <li>
                <Text>
                  <b>Firefox: </b>
                  {t(
                    'Click the padlock icon in the address bar > Click the arrow > More Information > Permissions tab > Set Send Notifications to "Allow" or manually visit: ',
                  )}
                  <span className="flex overflow-x-scroll scrollbar-hidden">
                    <code>about:preferences#privacy</code>
                  </span>
                </Text>
              </li>
              <li>
                <Text>
                  <b>Safari: </b>
                  {t(
                    'Safari > Settings/Preferences > Websites > Notifications',
                  )}
                </Text>
              </li>
            </ul>
          </>
        )}
        {browserNotificationsEnabled &&
          notificationPermission === 'default' && (
            <div className="flex flex-col md:flex-row gap-2">
              <Text className="flex flex-4 gap-1 flex-col">
                <span className="font-medium">{t('Enable notifications')}</span>
                <span>
                  {t(
                    'You\'ve not yet enabled notifications for this site. To receive alerts, you\'ll need to enable them by clicking on the "Enable notifications" button.',
                  )}
                </span>
              </Text>
              <div className="flex flex-1 justify-start md:justify-end items-center">
                <Button
                  size="fit"
                  onClick={requestNotificationPermission}
                >
                  {t('Enable notifications')}
                </Button>
              </div>
            </div>
          )}
      </SectionContent>
    </Section>
  );
};
