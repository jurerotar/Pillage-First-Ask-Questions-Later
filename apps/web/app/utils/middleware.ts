const ownedLocks = new Set<string>();

const worldLockName = (slug: string) => {
  return `pillage-first:${slug}`;
};

export const isGameWorldLocked = async (
  serverSlug: string,
): Promise<boolean> => {
  const { held } = await navigator.locks.query();
  const name = worldLockName(serverSlug);

  return (
    !ownedLocks.has(name) && (held?.some((lock) => lock.name === name) ?? false)
  );
};

export const acquireGameWorldLock = (
  serverSlug: string,
): Promise<() => Promise<void>> => {
  const name = worldLockName(serverSlug);
  return new Promise((resolve, reject) => {
    const released = navigator.locks.request(
      name,
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        if (!lock) {
          throw new DOMException(
            'This game world is already open in another tab.',
            'NoModificationAllowedError',
          );
        }

        ownedLocks.add(name);

        await new Promise<void>((release) => {
          resolve(() => {
            release();
            return released;
          });
        });
        ownedLocks.delete(name);
      },
    );
    released.catch(reject);
  });
};

export const doesGameWorldExist = async (
  serverSlug: string,
): Promise<boolean> => {
  try {
    const root = await navigator.storage.getDirectory();
    const rootHandle = await root.getDirectoryHandle(
      'pillage-first-ask-questions-later',
    );

    await rootHandle.getDirectoryHandle(serverSlug);
    return true;
  } catch {
    return false;
  }
};
