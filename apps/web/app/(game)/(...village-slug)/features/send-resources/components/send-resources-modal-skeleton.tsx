import type { ReactNode } from 'react';
import { DialogFooter } from 'app/components/ui/dialog';
import { Skeleton } from 'app/components/ui/skeleton';
import { resourceTypes } from '../utils/resources';

type SendResourcesModalSkeletonProps = {
  header?: ReactNode;
};

export const SendResourcesModalSkeleton = ({
  header,
}: SendResourcesModalSkeletonProps) => {
  return (
    <>
      {header}
      <div
        aria-busy="true"
        className="space-y-4"
      >
        <Skeleton className="h-5 w-40" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-16" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {resourceTypes.map((resource) => (
            <div
              key={resource}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="size-5" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="h-9 w-full" />
              <div className="flex justify-between">
                <Skeleton className="h-6 w-10" />
                <Skeleton className="h-6 w-10" />
              </div>
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
        <div className="flex gap-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="max-w-48 flex-1 space-y-2">
            <Skeleton className="h-4 w-14" />
            <div className="flex h-9 items-center">
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-20" />
        </DialogFooter>
      </div>
    </>
  );
};
