const { Pool } = require('pg');
const crypto = require('node:crypto');

const SEED_SERVICES = [
  { id: 'svc-api', name: 'VaultOps Core API', tier: 'backend', owner: 'Platform Team', status: 'healthy', latencyMs: 18 },
  { id: 'svc-pg', name: 'PostgreSQL Primary', tier: 'database', owner: 'Data Ops', status: 'healthy', latencyMs: 7 },
  { id: 'svc-proxy', name: 'Nginx Edge Gateway', tier: 'ingress', owner: 'SRE Team', status: 'healthy', latencyMs: 4 }
];

const SEED_INCIDENTS = [
  { id: 'inc-101', title: 'Verify Helm chart readiness probe timeout', severity: 'medium', status: 'resolved', assignee: 'Kartik' },
  { id: 'inc-102', title: 'Audit PostgreSQL connection pool metrics', severity: 'high', status: 'investigating', assignee: 'Aarav' },
  { id: 'inc-103', title: 'Validate Jenkins Docker-in-Docker pipeline', severity: 'low', status: 'open', assignee: 'Diya' }
];

let pool = null;
let memoryIncidents = [...SEED_INCIDENTS];
let memoryEvents = [];

async function initDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    return { mode: 'in-memory' };
  }
  pool = new Pool({ connectionString: url });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      assignee TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM incidents');
  if (rows[0].cnt === 0) {
    for (const inc of SEED_INCIDENTS) {
      await pool.query(
        'INSERT INTO incidents (id, title, severity, status, assignee) VALUES ($1, $2, $3, $4, $5)',
        [inc.id, inc.title, inc.severity, inc.status, inc.assignee]
      );
    }
  }
  return { mode: 'postgresql' };
}

function getStorageMode() {
  return pool ? 'postgresql' : 'in-memory';
}

function listServices() {
  return SEED_SERVICES;
}

async function listIncidents() {
  if (!pool) return memoryIncidents;
  const { rows } = await pool.query(
    'SELECT id, title, severity, status, assignee, created_at FROM incidents ORDER BY created_at DESC'
  );
  return rows;
}

async function createIncident({ title, severity = 'medium', assignee = 'Unassigned' }) {
  const item = {
    id: `inc-${crypto.randomUUID().slice(0, 6)}`,
    title: String(title).trim(),
    severity,
    status: 'open',
    assignee: String(assignee).trim()
  };
  if (!pool) {
    memoryIncidents.unshift(item);
    return item;
  }
  await pool.query(
    'INSERT INTO incidents (id, title, severity, status, assignee) VALUES ($1, $2, $3, $4, $5)',
    [item.id, item.title, item.severity, item.status, item.assignee]
  );
  return item;
}

async function updateIncidentStatus(id, status) {
  if (!pool) {
    const found = memoryIncidents.find((i) => i.id === id);
    if (!found) return null;
    found.status = status;
    return found;
  }
  const { rows } = await pool.query(
    'UPDATE incidents SET status = $1 WHERE id = $2 RETURNING id, title, severity, status, assignee',
    [status, id]
  );
  return rows[0] || null;
}

async function deleteIncident(id) {
  if (!pool) {
    const before = memoryIncidents.length;
    memoryIncidents = memoryIncidents.filter((i) => i.id !== id);
    return memoryIncidents.length < before;
  }
  const { rowCount } = await pool.query('DELETE FROM incidents WHERE id = $1', [id]);
  return rowCount > 0;
}

function recordTaskEvent({ source = 'k8s', task = 'audit', status = 'completed', pod = 'unknown' }) {
  const ev = {
    id: crypto.randomUUID().slice(0, 8),
    source,
    task,
    status,
    pod,
    timestamp: new Date().toISOString()
  };
  memoryEvents.unshift(ev);
  if (memoryEvents.length > 25) memoryEvents.pop();
  return ev;
}

function listTaskEvents() {
  return memoryEvents;
}

module.exports = {
  initDb,
  getStorageMode,
  listServices,
  listIncidents,
  createIncident,
  updateIncidentStatus,
  deleteIncident,
  recordTaskEvent,
  listTaskEvents
};
