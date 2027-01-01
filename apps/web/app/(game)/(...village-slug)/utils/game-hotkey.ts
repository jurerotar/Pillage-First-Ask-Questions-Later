import type { useHotkeys } from '@mantine/hooks';

export const gameHotkey = (
  key: string,
  action: (() => void) | null,
): useHotkeys.Hotkey => [
  key,
  (event) => {
    if (!action || event.defaultPrevented || event.isComposing) {
      return;
    }

    if (
      document.querySelector(
        '[role="dialog"], [role="alertdialog"], [role="menu"], [data-slot="popover-content"]',
      )
    ) {
      return;
    }

    event.preventDefault();
    action();
  },
  { preventDefault: false },
];
