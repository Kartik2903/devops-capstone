const express = require('express');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./db');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const VALID_STATUSES = new Set(['open', 'investigating', 'resolved']);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function maskValue(val) {
  if (!val) return null;
  if (val.length <= 4) return '••••';
  return `${val.slice(0, 2)}••••••${val.slice(-2)}`;
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    pod: os.hostname(),
    storage: db.getStorageMode(),
    env: process.env.APP_ENV || 'local',
    version: process.env.APP_VERSION || '1.0.0',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/ready', (_req, res) => {
  res.status(200).json({ ready: true, storage: db.getStorageMode() });
});

app.get('/api/services', (_req, res) => {
  res.json(db.listServices());
});

app.get('/api/incidents', async (_req, res) => {
  try {
    res.json(await db.listIncidents());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/incidents', async (req, res) => {
  const { title, severity = 'medium', assignee = 'Unassigned' } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Incident title is required' });
  }
  if (!VALID_SEVERITIES.has(severity)) {
    return res.status(400).json({ error: 'Invalid severity' });
  }
  try {
    const created = await db.createIncident({ title, severity, assignee });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/incidents/:id', async (req, res) => {
  const { status } = req.body || {};
  if (!VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    const updated = await db.updateIncidentStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ error: 'Incident not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/incidents/:id', async (req, res) => {
  try {
    const ok = await db.deleteIncident(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Incident not found' });
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/env-audit', (_req, res) => {
  const secretKey = process.env.API_SECRET || '';
  res.json({
    configMap: {
      APP_TITLE: process.env.APP_TITLE || 'VaultOps Capstone Console',
      APP_ENV: process.env.APP_ENV || 'local',
      APP_VERSION: process.env.APP_VERSION || '1.0.0',
      LOG_LEVEL: process.env.LOG_LEVEL || 'info'
    },
    secret: {
      API_SECRET_CONFIGURED: Boolean(secretKey),
      API_SECRET_MASKED: maskValue(secretKey),
      API_SECRET_SHA256: secretKey ? crypto.createHash('sha256').update(secretKey).digest('hex').slice(0, 12) : 'none'
    },
    taskEvents: db.listTaskEvents()
  });
});

app.post('/api/task-ping', (req, res) => {
  const ev = db.recordTaskEvent(req.body || {});
  res.status(201).json(ev);
});

if (require.main === module) {
  db.initDb()
    .then((info) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`VaultOps listening on port ${PORT} (storage=${info.mode})`);
      });
    })
    .catch((err) => {
      console.error('Database init failed, falling back to in-memory:', err.message);
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`VaultOps listening on port ${PORT} (storage=in-memory)`);
      });
    });
}

module.exports = app;
