import { useSyncExternalStore } from 'react';

type Channel = 'browser' | 'toast';

const storageKeys: Record<Channel, string> = {
  browser: 'pillage-first-browser-notifications',
  toast: 'pillage-first-game-toasts',
};
const changeEvent = 'pillage-first-game-notification-preferences-change';

export const isGameNotificationEnabled = (channel: Channel) => {
  return window.localStorage.getItem(storageKeys[channel]) !== 'off';
};

export const setGameNotificationEnabled = (
  channel: Channel,
  enabled: boolean,
) => {
  window.localStorage.setItem(storageKeys[channel], enabled ? 'on' : 'off');
  window.dispatchEvent(new Event(changeEvent));
};

const subscribe = (listener: () => void) => {
  window.addEventListener(changeEvent, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener('storage', listener);
  };
};

const getServerSnapshot = () => true;

export const useGameNotificationEnabled = (channel: Channel) => {
  return useSyncExternalStore(
    subscribe,
    () => isGameNotificationEnabled(channel),
    getServerSnapshot,
  );
};
