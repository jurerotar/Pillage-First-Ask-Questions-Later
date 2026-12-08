import type { SAHPoolUtil } from '@sqlite.org/sqlite-wasm';
import type { OpfsSahPoolOptions } from '@pillage-first/utils/facades/database';
import { toTransferableArrayBuffer } from 'app/(public)/workers/utils/array-buffer';

export type ExportServerWorkerReturn =
  | {
      resolved: true;
      databaseBuffer: ArrayBuffer;
    }
  | {
      resolved: false;
      error: string;
    };

globalThis.addEventListener(
  'message',
  async ({ data: serverSlug }: MessageEvent<string>) => {
    let opfsSahPool: SAHPoolUtil | null = null;

    try {
      const { default: sqlite3InitModule } = await import(
        '@sqlite.org/sqlite-wasm'
      );
      const sqlite3 = await sqlite3InitModule();

      const opfsSahPoolOptions: OpfsSahPoolOptions = {
        directory: `/pillage-first-ask-questions-later/${serverSlug}`,
        preserveOnInitFailure: true,
      };

      opfsSahPool = await sqlite3.installOpfsSAHPoolVfs(opfsSahPoolOptions);

      const exportedDb = await opfsSahPool.exportFile(`/${serverSlug}.sqlite3`);

      const buffer = toTransferableArrayBuffer(exportedDb);

      globalThis.postMessage(
        {
          resolved: true,
          databaseBuffer: buffer,
        } satisfies ExportServerWorkerReturn,
        [buffer],
      );
    } catch (error) {
      globalThis.postMessage({
        resolved: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      } satisfies ExportServerWorkerReturn);
    } finally {
      opfsSahPool?.pauseVfs();
      globalThis.close();
    }
  },
  { once: true },
);
