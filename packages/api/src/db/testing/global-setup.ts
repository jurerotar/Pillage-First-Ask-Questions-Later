import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { TestProject } from 'vitest/node';
import { createSeededDbBuffer } from './create-seeded-db-buffer';

const setup = async ({ provide }: TestProject): Promise<void> => {
  const sqlite3 = await sqlite3InitModule();
  provide('seededDbBuffer', createSeededDbBuffer(sqlite3));
};

export default setup;
