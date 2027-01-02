const FRESH_MS = 5 * 60 * 1000;
const RETAIN_MS = 30 * 60 * 1000;

export function createHomeResponseCache(now = Date.now) {
  let session = null;
  let generation = 0;
  const entries = new Map();
  const pending = new Map();

  function select(token) {
    if (token !== session) {
      session = token;
      generation++;
      entries.clear();
      pending.clear();
    }
  }
  function read(token, resource) {
    select(token);
    if (!token) return null;
    const entry = entries.get(resource);
    if (!entry || now() - entry.savedAt >= RETAIN_MS) {
      entries.delete(resource);
      return null;
    }
    return { value: entry.value, fresh: !entry.dirty && now() - entry.savedAt < FRESH_MS };
  }
  function load(token, resource, fetcher) {
    const cached = read(token, resource);
    if (!token) return Promise.resolve(undefined);
    if (cached?.fresh) return Promise.resolve(cached.value);
    if (pending.has(resource)) return pending.get(resource);
    const version = generation;
    const task = Promise.resolve().then(fetcher).then(value => {
      if (session !== token || generation !== version) return undefined;
      entries.set(resource, { value, savedAt: now(), dirty: false });
      return value;
    }).finally(() => {
      if (pending.get(resource) === task) pending.delete(resource);
    });
    pending.set(resource, task);
    return task;
  }
  function invalidate(token) {
    select(token);
    generation++;
    pending.clear();
    for (const entry of entries.values()) entry.dirty = true;
  }
  function clear() {
    session = null;
    generation++;
    entries.clear();
    pending.clear();
  }
  return { read, load, invalidate, clear };
}

export const homeResponseCache = createHomeResponseCache();