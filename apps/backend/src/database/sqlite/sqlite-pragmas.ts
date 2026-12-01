export interface SqliteExecutor {
  $queryRawUnsafe<T = unknown>(query: string): Promise<T>;
}

export function ensureSqliteConnectionLimit(databaseUrl: string): string {
  if (!databaseUrl.startsWith('file:')) {
    return databaseUrl;
  }
  const [basePart, queryPart] = databaseUrl.split('?');
  const params = new URLSearchParams(queryPart ?? '');
  if (!params.has('connection_limit')) {
    params.set('connection_limit', '1');
  }
  return `${basePart}?${params.toString()}`;
}

export async function applySqlitePragmas(client: SqliteExecutor): Promise<{
  journalMode: string;
  foreignKeys: number;
  busyTimeout: number;
}> {
  const journalRows = await client.$queryRawUnsafe<Array<{ journal_mode?: string }>>(
    'PRAGMA journal_mode = WAL;',
  );
  await client.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  await client.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');

  const fkRows =
    await client.$queryRawUnsafe<Array<{ foreign_keys?: number | bigint }>>('PRAGMA foreign_keys;');
  const timeoutRows =
    await client.$queryRawUnsafe<Array<{ timeout?: number | bigint }>>('PRAGMA busy_timeout;');

  return {
    journalMode: String(journalRows[0]?.journal_mode ?? '').toLowerCase(),
    foreignKeys: Number(fkRows[0]?.foreign_keys ?? 0),
    busyTimeout: Number(timeoutRows[0]?.timeout ?? 0),
  };
}
