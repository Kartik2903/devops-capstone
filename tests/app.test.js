const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../db');

test('Service catalog returns seeded services', () => {
  const services = db.listServices();
  assert.ok(services.length >= 3);
});

test('Incident CRUD works in memory fallback mode', async () => {
  const created = await db.createIncident({
    title: 'Automated test incident',
    severity: 'high',
    assignee: 'CI'
  });
  assert.ok(created.id.startsWith('inc-'));
  const updated = await db.updateIncidentStatus(created.id, 'resolved');
  assert.equal(updated.status, 'resolved');
  const deleted = await db.deleteIncident(created.id);
  assert.equal(deleted, true);
});

test('Task event recording stores Job/CronJob pings', () => {
  const ev = db.recordTaskEvent({ source: 'k8s-cronjob', task: 'health-audit', status: 'healthy', pod: 'cron-1' });
  assert.equal(ev.source, 'k8s-cronjob');
  assert.ok(db.listTaskEvents().length >= 1);
});

test('Frontend HTML exists with VaultOps title', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /VaultOps/);
});
