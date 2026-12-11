// 仅用于本地演练的凭据无关假数据库（不进 Function 包）。
// 复刻真实适配器语义：from().select()/insertIfAbsent()/insert()/update()，
// order() 兼容字符串与 { ascending } 两种写法。
// 真实适配器对 limit 上限校验（>1000 抛 database_invalid_operation），此处同步复刻。
const MAX_LIMIT = 1000;
export function createFakeDb(control = { mode: 'ok', dropTable: null, rejectTable: null, writes: [] }) {
  if (!Array.isArray(control.writes)) control.writes = [];
  const tables = new Map();
  const rowsOf = (table) => {
    if (!tables.has(table)) tables.set(table, []);
    return tables.get(table);
  };
  const pick = (row, columns) => (columns === '*' || columns === null
    ? { ...row }
    : Object.fromEntries(columns.split(',').map((c) => [c.trim(), row[c.trim()]])));

  const takeMode = (table) => {
    if (control.dropTable === table) { control.dropTable = null; return 'drop'; }
    if (control.rejectTable === table) { control.rejectTable = null; return 'reject'; }
    const mode = control.mode ?? 'ok';
    control.mode = 'ok';
    return mode;
  };

  function builder(table, mode, values) {
    const filters = [];
    let columns = '*';
    let orderBy = null, ascending = true, maxRows = Infinity, execution;
    const run = () => {
      if (mode === 'read' && Number.isFinite(maxRows) && maxRows > MAX_LIMIT) {
        const err = new Error('database_invalid_operation');
        err.name = 'BackendError'; err.code = 'database_invalid_operation';
        throw err;
      }
      const notifyWrite = () => { try { control.onWrite?.(table); } catch {} };
      const list = rowsOf(table);
      const match = (row) => filters.every(([key, value]) => row[key] === value);

      if (mode === 'read') {
        const selected = list.filter(match);
        if (orderBy) {
          selected.sort((a, b) => {
            const cmp = String(a[orderBy] ?? '').localeCompare(String(b[orderBy] ?? ''));
            return ascending ? cmp : -cmp;
          });
        }
        return { data: selected.slice(0, maxRows).map((row) => pick(row, columns)), error: null };
      }

      control.writes.push(table);

      if (mode === 'insert') {
        const unique = (values.onConflict ?? '').split(',').map((c) => c.trim()).filter(Boolean);
        if (unique.length && list.some((row) => unique.every((key) => row[key] === values.row[key]))) {
          return { data: [], error: null };
        }
        const writeMode = takeMode(table);
        if (writeMode === 'reject') return { data: null, error: { code: 'write_failed', status: 409 } };
        list.push({ ...values.row });
        if (writeMode === 'drop') throw new Error('simulated response loss');
        notifyWrite();
        return { data: [pick(values.row, columns)], error: null };
      }

      const writeMode = takeMode(table);
      if (writeMode === 'reject') return { data: null, error: { code: 'write_failed', status: 409 } };
      const matched = list.filter(match);
      for (const row of matched) Object.assign(row, values.row);
      if (writeMode === 'drop') throw new Error('simulated response loss');
      notifyWrite();
      return { data: matched.map((row) => pick(row, columns)), error: null };
    };

    const chain = {
      eq(key, value) { filters.push([key, value]); return chain; },
      limit(count) { maxRows = count; return chain; },
      order(name, options) {
        orderBy = String(name);
        ascending = options?.ascending !== false;
        return chain;
      },
      select(names) { if (typeof names === 'string') columns = names; return chain; },
      then(resolve, reject) { execution ??= Promise.resolve().then(run); return execution.then(resolve, reject); },
    };
    return chain;
  }

  return {
    control,
    from(table) {
      return {
        select: (columns) => builder(table, 'read', null).select(columns),
        insertIfAbsent: (row, options) => builder(table, 'insert', { row, onConflict: options?.onConflict }),
        insert: (row) => builder(table, 'insert', { row, onConflict: null }),
        update: (row) => builder(table, 'update', { row }),
      };
    },
    dump: (table) => rowsOf(table).map((row) => ({ ...row })),
    seed: (table, list) => { rowsOf(table).push(...list.map((r) => ({ ...r }))); },
  };
}

// 凭据无关假存储：内存对象表，接口与 storage.download 对齐。
export function createFakeStorage() {
  const objects = new Map();
  return {
    put(path, bytes, type = 'text/html') { objects.set(path, { bytes, type }); },
    async download(path) {
      const obj = objects.get(path);
      if (!obj) { const err = new Error('not found'); err.code = 'storage_object_not_found'; throw err; }
      return new Response(obj.bytes, { status: 200, headers: { 'content-type': obj.type } });
    },
    async createSignedUrl(path, ttl) { return { url: `https://fake.storage/${path}?ttl=${ttl}` }; },
    dump: () => [...objects.keys()],
  };
}