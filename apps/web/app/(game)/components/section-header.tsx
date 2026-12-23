import type { ReactNode } from 'react';

type SectionHeaderProps = {
  title: ReactNode;
  children: ReactNode;
};

export const SectionHeader = ({ title, children }: SectionHeaderProps) => (
  <div className="flex items-start gap-2">
    <div className="min-w-0 flex-1 wrap-anywhere">{title}</div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);
