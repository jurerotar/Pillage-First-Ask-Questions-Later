import { useHotkeys } from '@mantine/hooks';
import { useLocation, useNavigate } from 'react-router';

export const useReportShortcuts = (
  olderReportId: number | null,
  newerReportId: number | null,
) => {
  const { search } = useLocation();
  const navigate = useNavigate();

  const shortcut = (
    key: string,
    reportId?: number | null,
  ): useHotkeys.Hotkey => [
    key,
    (event) => {
      if (reportId === null || event.defaultPrevented || event.isComposing) {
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
      navigate({
        pathname:
          reportId === undefined ? '../reports' : `../reports/${reportId}`,
        search,
      });
    },
    { preventDefault: false },
  ];

  useHotkeys([
    shortcut('ArrowLeft', olderReportId),
    shortcut('ArrowRight', newerReportId),
    shortcut('Escape'),
  ]);
};
