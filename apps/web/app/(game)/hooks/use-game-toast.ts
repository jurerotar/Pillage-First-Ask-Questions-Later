import { useCallback } from 'react';
import { type ExternalToast, toast } from 'sonner';

type GameToastOptions = Omit<ExternalToast, 'id'> & {
  variant?: 'success' | 'warning' | 'error';
};

export const useGameToast = () => {
  return useCallback(
    (
      id: string,
      message: Parameters<typeof toast>[0],
      { variant, ...options }: GameToastOptions = {},
    ) => {
      const showToast = variant ? toast[variant] : toast;
      return showToast(message, { ...options, id });
    },
    [],
  );
};
