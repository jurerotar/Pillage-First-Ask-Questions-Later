import type { ReactNode } from 'react';
import { Skeleton } from 'app/components/ui/skeleton';

type SendTroopsModalSkeletonProps = {
  header: ReactNode;
};

export const SendTroopsModalSkeleton = ({
  header,
}: SendTroopsModalSkeletonProps) => {
  return (
    <>
      {header}
      <div
        aria-busy="true"
        className="space-y-6"
      >
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 md:gap-x-4">
          {Array.from({ length: 12 }, (_, index) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: Static placeholders mirror the troop grid.
              key={index}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="size-5" />
                <Skeleton className="h-3 w-6" />
              </div>
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
        <div className="flex items-end gap-4">
          <div className="w-1/2 space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-20" />
        </div>
      </div>
    </>
  );
};
