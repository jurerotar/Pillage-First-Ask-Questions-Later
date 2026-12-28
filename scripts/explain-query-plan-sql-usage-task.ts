import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sqlite3InitModule, {
  type BindableValue,
  type Sqlite3Static,
} from '@sqlite.org/sqlite-wasm';
import { createSeededDbBuffer } from '@pillage-first/api/testing';

const EXPORT_PATH = join('node_modules', '@pillage-first', 'dev');
const STATEMENTS_EXPORT_PATH = join(EXPORT_PATH, 'statements.sql');
const RESULTS_EXPORT_PATH = join(
  EXPORT_PATH,
  'statements-explain-query-plan.md',
);

const jsonArrayParameters = new Set([
  '$animal_filters',
  '$building_ids',
  '$damaged_buildings',
  '$effect_ids',
  '$effects',
  '$everyQuestId',
  '$fields',
  '$itemsUsed',
  '$listings',
  '$participants',
  '$quests',
  '$report_ids',
  '$requested_slot_bonuses',
  '$structures',
  '$tags',
  '$troops',
  '$types',
  '$unit_ids',
  '$units',
  '$updates',
  '$wounded_troops',
]);

const itemId = 1023; // ANIMAL_CAGE, equipable in the consumable slot.
const parameterValues = new Map<string, BindableValue>([
  ['$battle_ids', '[1]'],
  ['$loyalty_after', 0],
  ['$effect_name', 'woodProduction'],
  [
    '$heroes',
    JSON.stringify([
      {
        battleParticipantId: 1,
        heroId: 1,
        healthBefore: 100,
        healthAfter: 90,
        experienceGained: 10,
      },
    ]),
  ],
  ['$items', JSON.stringify([{ itemId, amount: 1 }])],
  [
    '$siege_results',
    JSON.stringify([
      { targeting: 'random', outcome: 'no-target', reason: 'target-missing' },
    ]),
  ],
  ['$slot', 'consumable'],
  ['$reason', 'missing-resources'],
  ['$reason_detail_json', '{}'],
  ['$resources', '{"wood":1,"clay":0,"iron":0,"wheat":0}'],
  ['$minimum_resources', '{"wood":0,"clay":0,"iron":0,"wheat":0}'],
  ['$building_id', 'MAIN_BUILDING'],
  ['$color', '#ffffff'],
  ['$description', 'explain query plan'],
  ['$effect_id', 'woodProduction'],
  ['$itemId', itemId],
  ['$item_id', itemId],
  ['$movement_type', 'reinforcement'],
  ['$name', 'explain query plan'],
  ['$outcome', 'none'],
  ['$perspective', 'attacker'],
  ['$player_slug', 'romans'],
  ['$resource', 'wood'],
  ['$rfc_param', '3339'],
  ['$scope', 'kingdom'],
  ['$slug', 'explain-query-plan'],
  ['$source', 'building'],
  ['$tab_name', 'overview'],
  ['$target', 'resources'],
  ['$type', 'buildingLevelChange'],
  ['$unit_id', 'LEGIONNAIRE'],
]);

const timestampParameters = new Set([
  '$collected_at',
  '$completed_at',
  '$last_updated_at',
  '$now',
  '$resolves_at',
  '$sells_at',
  '$starts_at',
  '$timestamp',
  '$updatedAt',
  '$updated_at',
]);

type QueryPlanResult =
  | {
      status: 'ok';
      details: string[];
    }
  | {
      status: 'error';
      error: string;
    };

type SqliteDatabase = InstanceType<Sqlite3Static['oo1']['DB']>;

type ExecutionResult = {
  vmInstructions: number | null;
  error?: string;
};

const createDatabaseCopy = (
  sqlite3: Sqlite3Static,
  buffer: Uint8Array,
): SqliteDatabase => {
  const database = new sqlite3.oo1.DB(':memory:');

  try {
    database.checkRc(
      sqlite3.capi.sqlite3_deserialize(
        database.pointer!,
        'main',
        sqlite3.wasm.allocFromTypedArray(buffer),
        buffer.byteLength,
        buffer.byteLength,
        sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
          sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE,
      ),
    );
    database.exec('PRAGMA foreign_keys = ON; PRAGMA cache_size = -20000;');
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
};

const bindValueForParameter = (parameter: string): BindableValue => {
  if (jsonArrayParameters.has(parameter)) {
    return '[]';
  }

  if (timestampParameters.has(parameter)) {
    return Date.now();
  }

  return parameterValues.get(parameter) ?? 1;
};

type Bind = Record<string, BindableValue> | undefined;

const createBindings = (database: SqliteDatabase) => {
  const [origin, target] = database.selectObjects(
    'SELECT id, tile_id FROM villages ORDER BY id LIMIT 2',
  );
  const effectId = database.selectValue(
    "SELECT id FROM effect_ids WHERE effect = 'woodProduction'",
  );
  const freeTile = database.selectValue(`
    SELECT t.id FROM tiles t JOIN tile_type_ids tt ON tt.id = t.type_id
    WHERE tt.type = 'free' AND NOT EXISTS (SELECT 1 FROM villages WHERE tile_id = t.id)
    ORDER BY t.id LIMIT 1
  `);
  if (!origin || !target || effectId == null || freeTile == null) {
    throw new Error(
      'Missing seeded villages, free tile or wood production effect',
    );
  }
  const defaults: Record<string, BindableValue> = {
    $events: JSON.stringify([
      ['buildingLevelChange', Date.now(), 1000, origin.id, '{}'],
    ]),
    $village_id: origin.id,
    $target_village_id: target.id,
    $tile_id: origin.tile_id,
    $source_tile_id: origin.tile_id,
    $village_tile_id: origin.tile_id,
    $origin_tile_id: origin.tile_id,
    $target_tile_id: target.tile_id,
  };
  return (sql: string, parameters: Set<string>): Bind => {
    if (parameters.size === 0) {
      return undefined;
    }
    const bind: Record<string, BindableValue> = {};
    for (const parameter of parameters) {
      bind[parameter] = defaults[parameter] ?? bindValueForParameter(parameter);
    }
    // The same parameter can refer to different domains across statements.
    if (
      parameters.has('$target') &&
      /INSERT INTO battle_report_conquests/iu.test(sql)
    ) {
      bind.$target = 'village';
    }
    if (
      parameters.has('$type') &&
      /^(INSERT INTO|UPDATE) effects\b/iu.test(sql)
    ) {
      bind.$type = 'base';
    }
    if (
      parameters.has('$effect_id') &&
      !/effect\s*=\s*\$effect_id/iu.test(sql)
    ) {
      bind.$effect_id = effectId;
    }
    if (parameters.has('$tile_id') && /INSERT INTO villages\b/iu.test(sql)) {
      bind.$tile_id = freeTile;
    }
    if (
      parameters.has('$field_id') &&
      /INSERT INTO building_fields\b/iu.test(sql)
    ) {
      bind.$field_id = 19; // First town slot outside the resource fields.
      bind.$building_id = 'WAREHOUSE';
    }
    return bind;
  };
};

const splitSqlStatements = (
  sql: string,
  buildBind: ReturnType<typeof createBindings>,
) => {
  const parameters = new Set<string>();
  const statements: { sql: string; bind: Bind }[] = [];
  let result = '';

  const flush = () => {
    const text = result.trim();
    if (text && text !== ';') {
      statements.push({ sql: text, bind: buildBind(text, parameters) });
    }
    result = '';
    parameters.clear();
  };
  let quotedString: string | null = null;
  let isLineComment = false;
  let isBlockComment = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const nextCharacter = sql[index + 1];

    if (isLineComment) {
      if (character === '\n') {
        result += '\n';
        isLineComment = false;
      }
      continue;
    }

    if (isBlockComment) {
      if (character === '*' && nextCharacter === '/') {
        index += 1;
        isBlockComment = false;
      } else if (character === '\n') {
        result += '\n';
      }
      continue;
    }

    if (quotedString !== null) {
      result += character;

      if (character === quotedString) {
        if (nextCharacter === quotedString) {
          result += nextCharacter;
          index += 1;
        } else {
          quotedString = null;
        }
      }

      continue;
    }

    if (
      character === '"' ||
      character === "'" ||
      character === '`' ||
      character === '['
    ) {
      result += character;
      quotedString = character === '[' ? ']' : character;
      continue;
    }

    if (character === '-' && nextCharacter === '-') {
      index += 1;
      isLineComment = true;
      continue;
    }

    if (character === '/' && nextCharacter === '*') {
      index += 1;
      result += ' ';
      isBlockComment = true;
      continue;
    }

    if (character === '$') {
      const parameter = /^\$[A-Za-z_][A-Za-z0-9_]*/u.exec(
        sql.slice(index),
      )?.[0];
      if (parameter) {
        parameters.add(parameter);
        result += parameter;
        index += parameter.length - 1;
        continue;
      }
    }

    result += character;
    if (character === ';') {
      flush();
    }
  }

  flush();
  return statements;
};

const errorToString = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
};

const explainQueryPlan = (
  database: SqliteDatabase,
  sql: string,
  bind: Bind,
): QueryPlanResult => {
  try {
    return {
      status: 'ok',
      details: database
        .selectObjects(`EXPLAIN QUERY PLAN ${sql}`, bind)
        .map(({ detail }) => detail as string),
    };
  } catch (error) {
    return { status: 'error', error: errorToString(error) };
  }
};

const measureExecution = (
  sqlite3: Sqlite3Static,
  database: SqliteDatabase,
  sql: string,
  bind: Bind,
): ExecutionResult => {
  let statement: ReturnType<SqliteDatabase['prepare']> | undefined;
  const instructions = (): number | null =>
    statement
      ? sqlite3.capi.sqlite3_stmt_status(
          statement.pointer!,
          sqlite3.capi.SQLITE_STMTSTATUS_VM_STEP,
          0,
        )
      : null;

  try {
    statement = database.prepare(sql);
    if (bind) {
      statement.bind(bind);
    }
    // Step through the C API so expected constraint failures are recorded in the
    // report without the OO wrapper also printing their SQL to stderr.
    let result: number;
    do {
      result = sqlite3.capi.sqlite3_step(statement.pointer!);
    } while (result === sqlite3.capi.SQLITE_ROW);
    if (result !== sqlite3.capi.SQLITE_DONE) {
      throw new Error(sqlite3.capi.sqlite3_errmsg(database.pointer!));
    }
    return { vmInstructions: instructions() };
  } catch (error) {
    return { vmInstructions: instructions(), error: errorToString(error) };
  } finally {
    statement?.finalize();
  }
};

const compactText = (value: string): string => {
  return value.replaceAll(/\s+/gu, ' ').trim();
};

const formatResult = ({
  index,
  statement,
  queryPlan,
  execution,
}: {
  index: number;
  statement: string;
  queryPlan: QueryPlanResult;
  execution: ExecutionResult;
}): string => {
  const sql = compactText(statement);

  const plan =
    queryPlan.status === 'error'
      ? `ERROR: ${compactText(queryPlan.error)}`
      : queryPlan.details.map(compactText).join(' | ');

  const executionStatus = execution.error
    ? `ERROR: ${compactText(execution.error)}`
    : 'ok';
  return `${index}\t${sql}\t${execution.vmInstructions ?? 'N/A'}\t${plan}\t${executionStatus}`;
};

export const main = async (): Promise<void> => {
  const statementsSql = await readFile(STATEMENTS_EXPORT_PATH, 'utf8');
  const sqlite3 = await sqlite3InitModule();
  const seededDbBuffer = createSeededDbBuffer(sqlite3);
  let errors = 0;
  let executionErrors = 0;
  const reader = createDatabaseCopy(sqlite3, seededDbBuffer);
  const statements = splitSqlStatements(statementsSql, createBindings(reader));
  const results: string[] = [];
  try {
    for (const [index, { sql: statement, bind }] of statements.entries()) {
      // WITH can introduce a write. Only plain SELECTs share a database.
      const rawDatabase = /^SELECT\b/iu.test(statement)
        ? reader
        : createDatabaseCopy(sqlite3, seededDbBuffer);
      try {
        const queryPlan = explainQueryPlan(rawDatabase, statement, bind);
        const execution = measureExecution(
          sqlite3,
          rawDatabase,
          statement,
          bind,
        );
        if (queryPlan.status === 'error') {
          errors += 1;
        }
        if (execution.error) {
          executionErrors += 1;
        }
        results.push(
          formatResult({
            index: index + 1,
            statement,
            queryPlan,
            execution,
          }),
        );
      } finally {
        if (rawDatabase !== reader) {
          rawDatabase.close();
        }
      }
    }
  } finally {
    reader.close();
  }

  const output = [
    `# SQLite EQP (${statements.length})`,
    `# SQLite ${sqlite3.version.libVersion}; plain SELECTs share a seeded database. Other statements use fresh copies. Foreign keys are enabled.`,
    `# ${errors} errors; static extraction cannot resolve every template or runtime temporary table.`,
    `# ${executionErrors} execution errors; VM counts on failed executions are partial, and N/A means preparation failed.`,
    '# Counts use example bindings and include execution of every result row; they are not production workload measurements.',
    '# id<TAB>sql<TAB>vm_instructions<TAB>plan<TAB>execution',
    ...results,
    '',
  ].join('\n');

  await mkdir(dirname(RESULTS_EXPORT_PATH), { recursive: true });
  await writeFile(RESULTS_EXPORT_PATH, output, 'utf8');

  process.stdout.write(
    `Wrote ${statements.length} SQL query plans with VM instruction counts (${errors} plan errors, ${executionErrors} execution errors) to ${RESULTS_EXPORT_PATH}\n`,
  );
};
