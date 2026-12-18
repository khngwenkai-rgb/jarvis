const MAX_BODY = 96 * 1024;
const CODE_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const TOMBSTONE_DAYS = 30;

let schemaReady = false;

async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS vaults (code TEXT PRIMARY KEY, doc TEXT NOT NULL, updated_at INTEGER NOT NULL)"
  ).run();
  schemaReady = true;
}

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "POST, OPTIONS"
    }
  });
}

function cleanItems(list, kind) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list.slice(0, 400)) {
    if (!raw || typeof raw !== "object") continue;
    const id = String(raw.id || "").slice(0, 40);
    if (!id) continue;
    const created = Number(raw.createdAt) || Date.now();
    const updated = Number(raw.updatedAt) || created;
    const item = { id, createdAt: created, updatedAt: updated };
    if (kind === "task") {
      item.title = String(raw.title || "").slice(0, 240);
      item.done = Boolean(raw.done);
      if (!item.title) continue;
    } else {
      item.text = String(raw.text || "").slice(0, 600);
      if (!item.text) continue;
    }
    if (raw.deletedAt) item.deletedAt = Number(raw.deletedAt) || updated;
    out.push(item);
  }
  return out;
}

function mergeItems(a, b) {
  const map = new Map();
  for (const item of a) map.set(item.id, item);
  for (const item of b) {
    const prev = map.get(item.id);
    if (!prev || (item.updatedAt || 0) > (prev.updatedAt || 0)) map.set(item.id, item);
  }
  return [...map.values()];
}

function prune(list) {
  const cutoff = Date.now() - TOMBSTONE_DAYS * 86400000;
  return list.filter((item) => !item.deletedAt || item.deletedAt > cutoff);
}

async function handleSync(request, env, origin) {
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "Vault is too large" }, 413, origin);
    body = JSON.parse(text);
  } catch (err) {
    return json({ error: "Invalid JSON" }, 400, origin);
  }

  const code = String(body.code || "").toUpperCase();
  if (!CODE_RE.test(code)) return json({ error: "Invalid sync code" }, 400, origin);

  await ensureSchema(env);
  const incoming = {
    tasks: prune(cleanItems(body.tasks, "task")),
    notes: prune(cleanItems(body.notes, "note"))
  };

  const row = await env.DB.prepare("SELECT doc FROM vaults WHERE code = ?").bind(code).first();
  let stored = { tasks: [], notes: [] };
  if (row && row.doc) {
    try {
      stored = JSON.parse(row.doc);
    } catch (err) {
      stored = { tasks: [], notes: [] };
    }
  }

  const merged = {
    tasks: prune(mergeItems(stored.tasks || [], incoming.tasks)),
    notes: prune(mergeItems(stored.notes || [], incoming.notes))
  };
  const now = Date.now();
  const doc = JSON.stringify(merged);

  await env.DB.prepare(
    "INSERT INTO vaults (code, doc, updated_at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at"
  )
    .bind(code, doc, now)
    .run();

  return json({ tasks: merged.tasks, notes: merged.notes, updatedAt: now }, 200, origin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "*";

    if (url.pathname === "/api/health") {
      return json({ ok: true, service: "jarvis-sync" }, 200, origin);
    }

    if (url.pathname === "/api/sync") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": origin,
            "access-control-allow-headers": "content-type",
            "access-control-allow-methods": "POST, OPTIONS",
            "access-control-max-age": "86400"
          }
        });
      }
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
      return handleSync(request, env, origin);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Not found" }, 404, origin);
    }

    return env.ASSETS.fetch(request);
  }
};
