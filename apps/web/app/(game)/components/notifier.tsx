import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { calculateGatherersHutGatheringResources } from '@pillage-first/game-assets/utils/gatherers-hut';
import type {
  ApiNotificationEvent,
  EventApiNotificationEvent,
  ScheduledBuildingConstructionCancelledNotificationEvent,
} from '@pillage-first/types/api-events';
import type { Server } from '@pillage-first/types/models/server';
import { getTroopAmount } from '@pillage-first/types/models/troop';
import type { Village } from '@pillage-first/types/models/village';
import {
  isAdventureTroopMovementEvent,
  isAnimalCageProductionEvent,
  isBuildingLevelChangeEvent,
  isFindNewVillageTroopMovementEvent,
  isGatherersHutGatheringTripEvent,
  isHeroRevivalEvent,
  isHuntersLodgeHuntEvent,
  isOffensiveTroopMovementType,
  isReinforcementsTroopMovementEvent,
  isRelocationTroopMovementEvent,
  isTroopMovementEvent,
  isTroopTrainingEvent,
  isUnitImprovementEvent,
  isUnitResearchEvent,
} from '@pillage-first/utils/guards/event';
import { tileIdToCoordinates } from '@pillage-first/utils/map';
import { reportListingsCacheKey } from 'app/(game)/constants/query-keys';
import { isGameNotificationEnabled } from 'app/(game)/hooks/notifications/use-game-notification-preferences';
import { useGetNotificationPreference } from 'app/(game)/hooks/notifications/use-get-notification-preference';
import { useNotificationPermission } from 'app/(game)/hooks/notifications/use-notification-permission';
import { useApiWorker } from 'app/(game)/hooks/use-api-worker';
import { useGameToast } from 'app/(game)/hooks/use-game-toast';
import { usePlayerVillageListing } from 'app/(game)/hooks/use-player-village-listing';
import { useServer } from 'app/(game)/hooks/use-server';
import { useTabFocus } from 'app/(game)/hooks/use-tab-focus';
import { useIntl } from 'app/hooks/use-intl';
import {
  isControllerMessageErrorNotificationMessageEvent,
  isEventCreatedNotificationMessageEvent,
  isEventResolvedNotificationMessageEvent,
  isScheduledBuildingConstructionCancelledNotificationMessageEvent,
} from 'app/utils/api-notification-event-guards';

type NotificationFactoryArgs = {
  formatNumber: (value: number) => string;
  t: TFunction;
  mapSize: Server['configuration']['mapSize'];
  playerVillagesMap: Map<Village['id'], Village['name']>;
};

type NotificationInfo = {
  toastTitle: string;
  browserEnabledByDefault?: boolean;
  body?: string;
};

const showBrowserNotification = async (
  title: string,
  options?: NotificationOptions,
): Promise<void> => {
  if (
    !isGameNotificationEnabled('browser') ||
    (!document.hidden && document.hasFocus()) ||
    !('Notification' in window) ||
    window.Notification.permission !== 'granted'
  ) {
    return;
  }

  const registration =
    'serviceWorker' in navigator && navigator.serviceWorker.controller
      ? await navigator.serviceWorker.getRegistration()
      : undefined;

  if (
    !isGameNotificationEnabled('browser') ||
    (!document.hidden && document.hasFocus())
  ) {
    return;
  }

  if (registration) {
    await registration.showNotification(title, options);
    return;
  }

  try {
    new window.Notification(title, options);
  } catch (error) {
    const isIllegalConstructorError =
      error instanceof TypeError &&
      error.message.includes('Illegal constructor');

    if (!isIllegalConstructorError) {
      throw error;
    }
  }
};

const getTileCoordinates = (
  tileId: number,
  mapSize: Server['configuration']['mapSize'],
) => tileIdToCoordinates(tileId, mapSize);

const getGatheredResourcesText = (
  troopAmount: number,
  t: TFunction,
  formatNumber: NotificationFactoryArgs['formatNumber'],
): string => {
  const [wood, clay, iron, wheat] =
    calculateGatherersHutGatheringResources(troopAmount);

  return [
    t('{{amount}} wood', { amount: formatNumber(wood) }),
    t('{{amount}} clay', { amount: formatNumber(clay) }),
    t('{{amount}} iron', { amount: formatNumber(iron) }),
    t('{{amount}} wheat', { amount: formatNumber(wheat) }),
  ].join(', ');
};

const getEventResolvedInfo = (
  event: EventApiNotificationEvent,
  { t, formatNumber, mapSize, playerVillagesMap }: NotificationFactoryArgs,
): NotificationInfo | undefined => {
  if (isBuildingLevelChangeEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
    const { level, previousLevel } = event;
    const isDowngradeEvent = level < previousLevel;

    const toastTitle = t(
      isDowngradeEvent
        ? '{{buildingName}} downgraded in {{villageName}}'
        : '{{buildingName}} upgraded in {{villageName}}',
      {
        buildingName,
        villageName,
      },
    );

    return {
      toastTitle,
      browserEnabledByDefault: true,
      body: t(
        isDowngradeEvent
          ? '{{buildingName}} was downgraded to level {{level}} in {{villageName}}'
          : '{{buildingName}} was upgraded to level {{level}} in {{villageName}}',
        {
          buildingName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isUnitResearchEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);

    const toastTitle = t('{{unitName}} researched in {{villageName}}', {
      unitName,
      villageName,
    });

    return {
      toastTitle,
      browserEnabledByDefault: true,
    };
  }

  if (isUnitImprovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { level } = event;

    const toastTitle = t('{{unitName}} upgraded in {{villageName}}', {
      unitName,
      villageName,
    });

    return {
      toastTitle,
      browserEnabledByDefault: true,
      body: t(
        '{{unitName}} was upgraded to level {{level}} in {{villageName}}',
        {
          unitName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isRelocationTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    const toastTitle = t('Relocation finished');

    return {
      toastTitle,
      body: t(
        'Troops relocated to coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isFindNewVillageTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    const toastTitle = t('New village founded');

    return {
      toastTitle,
      body: t(
        'Settlers from {{villageName}} found a new village at coordinates ({{x}}|{{y}})',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isGatherersHutGatheringTripEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const troopAmount = getTroopAmount(event.troops);

    return {
      toastTitle: t('Gathering expedition returned to {{villageName}}', {
        villageName,
      }),
      body: t('{{resources}} gathered by {{count}} troops', {
        count: troopAmount,
        resources: getGatheredResourcesText(troopAmount, t, formatNumber),
      }),
    };
  }

  if (isHuntersLodgeHuntEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t('Hunting party returned to {{villageName}}', {
        villageName,
      }),
      body: t('Hunting party returned with captured animals.', {
        level: event.huntingPartyLevel,
      }),
    };
  }

  return;
};

const getEventCreatedInfo = (
  event: EventApiNotificationEvent,
  { t, mapSize, playerVillagesMap }: NotificationFactoryArgs,
): NotificationInfo | undefined => {
  if (isBuildingLevelChangeEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
    const { level, previousLevel } = event;
    const isDowngradeEvent = level < previousLevel;

    return {
      toastTitle: t(
        isDowngradeEvent
          ? '{{buildingName}} level {{level}} downgrade started in {{villageName}}'
          : '{{buildingName}} level {{level}} upgrade started in {{villageName}}',
        {
          buildingName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isUnitResearchEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);

    return {
      toastTitle: t('{{unitName}} research started in {{villageName}}', {
        unitName,
        villageName,
      }),
    };
  }

  if (isUnitImprovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { level } = event;

    return {
      toastTitle: t(
        '{{unitName}} level {{level}} upgrade started in {{villageName}}',
        {
          unitName,
          level,
          villageName,
        },
      ),
    };
  }

  if (isAdventureTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    return {
      toastTitle: t('Hero sent on adventure from {{villageName}}', {
        villageName,
      }),
    };
  }

  if (isHeroRevivalEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    return {
      toastTitle: t('Hero revival started in {{villageName}}', { villageName }),
    };
  }

  if (isReinforcementsTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Reinforcements sent to coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isRelocationTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Relocation of troops to coordinates ({{x}}|{{y}}) has started from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isFindNewVillageTroopMovementEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);

    return {
      toastTitle: t(
        'Settlers sent to found a new village at coordinates ({{x}}|{{y}}) from {{villageName}}',
        {
          villageName,
          x,
          y,
        },
      ),
    };
  }

  if (isTroopMovementEvent(event) && isOffensiveTroopMovementType(event.type)) {
    const villageName = playerVillagesMap.get(event.villageId);

    if (!villageName) {
      return;
    }

    const { x, y } = getTileCoordinates(event.targetTileId, mapSize);
    const route = { villageName, x, y };

    switch (event.type) {
      case 'troopMovementRaid':
        return {
          toastTitle: t(
            'Raid sent from {{villageName}} to ({{x}}|{{y}})',
            route,
          ),
        };
      case 'troopMovementScouting':
        return {
          toastTitle: t(
            'Scouts sent from {{villageName}} to ({{x}}|{{y}})',
            route,
          ),
        };
      case 'troopMovementAnimalCapture':
        return {
          toastTitle: t(
            'Hero sent from {{villageName}} to capture animals at ({{x}}|{{y}})',
            route,
          ),
        };
      case 'troopMovementOasisOccupation':
        return {
          toastTitle: t(
            'Troops sent to occupy oasis at coordinates ({{x}}|{{y}}) from {{villageName}}',
            route,
          ),
        };
    }
  }

  if (isGatherersHutGatheringTripEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const troopAmount = getTroopAmount(event.troops);

    return {
      toastTitle: t(
        'Gathering party of {{count}} troops sent out from {{villageName}}',
        {
          count: troopAmount,
          villageName,
        },
      ),
    };
  }

  if (isHuntersLodgeHuntEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t(
        'Level {{level}} hunting party sent out from {{villageName}}',
        {
          level: event.huntingPartyLevel,
          villageName,
        },
      ),
    };
  }

  if (isAnimalCageProductionEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;

    return {
      toastTitle: t(
        'Added {{count}} animal cages to production queue in {{villageName}}',
        {
          count: event.amount,
          villageName,
        },
      ),
    };
  }

  if (isTroopTrainingEvent(event)) {
    const villageName = playerVillagesMap.get(event.villageId)!;
    const unitName = t(`UNITS.${event.unitId}.NAME`);
    const { amount } = event;

    return {
      toastTitle: t(
        'Added {{count}} {{unitName}} to training queue in {{villageName}}',
        {
          count: amount,
          unitName,
          villageName,
        },
      ),
    };
  }

  return;
};

const getScheduledBuildingConstructionCancelledInfo = (
  event: ScheduledBuildingConstructionCancelledNotificationEvent,
  { t, formatNumber, playerVillagesMap }: NotificationFactoryArgs,
): NotificationInfo => {
  const villageName = playerVillagesMap.get(event.villageId)!;
  const buildingName = t(`BUILDINGS.${event.buildingId}.NAME`);
  const { level } = event;
  const body =
    event.reasonDetail.type === 'missing-resources'
      ? t(
          'Queued construction was cancelled because resources were missing: {{wood}} wood, {{clay}} clay, {{iron}} iron, {{wheat}} wheat.',
          {
            wood: formatNumber(event.reasonDetail.missingResources[0]),
            clay: formatNumber(event.reasonDetail.missingResources[1]),
            iron: formatNumber(event.reasonDetail.missingResources[2]),
            wheat: formatNumber(event.reasonDetail.missingResources[3]),
          },
        )
      : t(
          event.reasonDetail.unmetRequirements.length === 1
            ? 'Queued construction was cancelled because 1 requirement was missing.'
            : 'Queued construction was cancelled because {{count}} requirements were missing.',
          {
            count: event.reasonDetail.unmetRequirements.length,
          },
        );

  return {
    toastTitle: t(
      level === 1
        ? '{{buildingName}} construction cancelled in {{villageName}}'
        : '{{buildingName}} level {{level}} upgrade cancelled in {{villageName}}',
      {
        buildingName,
        level,
        villageName,
      },
    ),
    body,
  };
};

type NotifierProps = {
  serverSlug: Server['slug'];
};

export const Notifier = ({ serverSlug }: NotifierProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const gameToast = useGameToast();
  const getNotificationPreference = useGetNotificationPreference();
  const { subscribeToApiWorkerNotifications } = useApiWorker(serverSlug);
  const notificationPermission = useNotificationPermission();
  const isTabFocused = useTabFocus();
  const { server, mapSize } = useServer();
  const { playerVillages } = usePlayerVillageListing();

  const playerVillagesMap = useMemo(() => {
    return new Map<Village['id'], Village['name']>(
      playerVillages.map(({ id, name }) => [id, name]),
    );
  }, [playerVillages]);

  useEffect(() => {
    const notify = async (
      id: string,
      { toastTitle, body, browserEnabledByDefault = false }: NotificationInfo,
      variant?: 'warning' | 'error',
    ) => {
      gameToast(id, toastTitle, {
        description: body,
        variant,
        richColors: variant ? true : undefined,
      });

      if (
        !isGameNotificationEnabled('browser') ||
        notificationPermission !== 'granted' ||
        isTabFocused
      ) {
        return;
      }

      const preference = getNotificationPreference(id);
      if (preference?.browserEnabled ?? browserEnabledByDefault) {
        await showBrowserNotification(
          `${toastTitle} | Pillage First! - ${server.name}`,
          { body },
        );
      }
    };

    const handleMessage = async (event: MessageEvent<ApiNotificationEvent>) => {
      if (isEventCreatedNotificationMessageEvent(event)) {
        const { data } = event;
        const info = getEventCreatedInfo(data, {
          formatNumber,
          t,
          mapSize,
          playerVillagesMap,
        });

        if (info) {
          await notify(`event-started:${data.type}`, info);
        }
        return;
      }

      if (
        isScheduledBuildingConstructionCancelledNotificationMessageEvent(event)
      ) {
        const { data } = event;
        void queryClient.invalidateQueries({
          queryKey: [reportListingsCacheKey],
        });
        const info = getScheduledBuildingConstructionCancelledInfo(data, {
          formatNumber,
          t,
          mapSize,
          playerVillagesMap,
        });

        await notify(
          'scheduled-building-construction-cancelled',
          info,
          'warning',
        );
        return;
      }

      if (isControllerMessageErrorNotificationMessageEvent(event)) {
        const { data } = event;
        const {
          error: { message },
        } = data;

        await notify(
          'game-error',
          { toastTitle: t('An error has occurred'), body: message },
          'error',
        );
        return;
      }

      if (!isEventResolvedNotificationMessageEvent(event)) {
        return;
      }

      const { data } = event;

      const info = getEventResolvedInfo(data, {
        formatNumber,
        t,
        mapSize,
        playerVillagesMap,
      });

      if (!info) {
        return;
      }

      await notify(`event-resolved:${data.type}`, info);
    };

    return subscribeToApiWorkerNotifications(handleMessage);
  }, [
    formatNumber,
    gameToast,
    getNotificationPreference,
    t,
    notificationPermission,
    isTabFocused,
    server,
    mapSize,
    playerVillagesMap,
    queryClient,
    subscribeToApiWorkerNotifications,
  ]);

  return null;
};
