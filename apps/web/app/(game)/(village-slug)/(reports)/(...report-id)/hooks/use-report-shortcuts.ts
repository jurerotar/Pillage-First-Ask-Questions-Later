import { useHotkeys } from '@mantine/hooks';
import { useLocation, useNavigate } from 'react-router';
import { gameHotkey } from '../../../utils/game-hotkey';

export const useReportShortcuts = (
  olderReportId: number | null,
  newerReportId: number | null,
) => {
  const { search } = useLocation();
  const navigate = useNavigate();

  const openReport = (id: number | null) => {
    if (id === null) {
      return null;
    }

    return () => navigate({ pathname: `../reports/${id}`, search });
  };

  useHotkeys([
    gameHotkey('ArrowLeft', openReport(olderReportId)),
    gameHotkey('ArrowRight', openReport(newerReportId)),
    gameHotkey('Escape', () => navigate({ pathname: '../reports', search })),
  ]);
};
