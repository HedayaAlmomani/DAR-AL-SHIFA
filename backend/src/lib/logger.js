// Minimal dependency-free structured logger. Emits one JSON object per line so
// logs are machine-parseable by any aggregator, while staying readable.
//
// Level is read from LOG_LEVEL on every call (so tests can tune it); it falls
// back to "silent" under NODE_ENV=test and "info" otherwise, keeping test
// output clean without suppressing production logs.

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

const threshold = () => {
  const lvl = process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info");
  return LEVELS[lvl] ?? LEVELS.info;
};

const serializeMeta = (meta) => {
  if (meta == null) return {};
  if (meta instanceof Error) {
    return { err: { name: meta.name, message: meta.message, stack: meta.stack } };
  }
  if (typeof meta === "object") {
    // Pull a nested Error (e.g. { err }) into a serializable shape.
    const out = {};
    for (const [k, v] of Object.entries(meta)) {
      out[k] = v instanceof Error ? { name: v.name, message: v.message, stack: v.stack } : v;
    }
    return out;
  }
  return { meta };
};

const safeStringify = (obj) => {
  try {
    return JSON.stringify(obj);
  } catch {
    const seen = new WeakSet();
    return JSON.stringify(obj, (_k, v) => {
      if (typeof v === "object" && v !== null) {
        if (seen.has(v)) return "[Circular]";
        seen.add(v);
      }
      return v;
    });
  }
};

const emit = (level, msg, meta) => {
  if (LEVELS[level] < threshold()) return;
  const entry = { level, time: new Date().toISOString(), msg, ...serializeMeta(meta) };
  const line = safeStringify(entry) + "\n";
  if (level === "error" || level === "warn") process.stderr.write(line);
  else process.stdout.write(line);
};

export const logger = {
  debug: (msg, meta) => emit("debug", msg, meta),
  info:  (msg, meta) => emit("info", msg, meta),
  warn:  (msg, meta) => emit("warn", msg, meta),
  error: (msg, meta) => emit("error", msg, meta),
};

export default logger;
