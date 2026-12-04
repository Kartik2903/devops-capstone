const STATUSES = ['open', 'investigating', 'resolved'];
let incidents = [];

const el = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderIncidents() {
  const filter = el('severity-filter').value;
  const visible = incidents.filter((i) => filter === 'all' || i.severity === filter);

  el('kpi-total').textContent = incidents.length;
  el('kpi-open').textContent = incidents.filter((i) => i.status === 'open').length;
  el('kpi-inv').textContent = incidents.filter((i) => i.status === 'investigating').length;
  el('kpi-res').textContent = incidents.filter((i) => i.status === 'resolved').length;

  for (const st of STATUSES) {
    const items = visible.filter((i) => i.status === st);
    el(`cnt-${st}`).textContent = items.length;
    const idx = STATUSES.indexOf(st);
    el(`col-${st}`).innerHTML =
      items.length === 0
        ? '<p style="font-size:0.8rem;color:#6b7280;text-align:center;">No incidents</p>'
        : items
            .map((i) => {
              const next = idx < STATUSES.length - 1 ? `<button class="mini-btn" data-adv="${i.id}" data-next="${STATUSES[idx + 1]}">Advance →</button>` : '';
              return `
                <article class="card">
                  <span class="sev sev-${esc(i.severity)}">${esc(i.severity)}</span>
                  <h3>${esc(i.title)}</h3>
                  <div class="card-foot">
                    <span>${esc(i.assignee)}</span>
                    <div>${next} <button class="mini-btn" data-del="${i.id}">×</button></div>
                  </div>
                </article>`;
            })
            .join('');
  }
}

async function refreshAll() {
  const [healthRes, incRes, svcRes, envRes] = await Promise.all([
    fetch('/api/health'),
    fetch('/api/incidents'),
    fetch('/api/services'),
    fetch('/api/env-audit')
  ]);
  const health = await healthRes.json();
  el('pod-meta').textContent = `Pod: ${health.pod} | Env: ${health.env} | v${health.version}`;
  el('storage-pill').textContent = `DB: ${health.storage}`;

  incidents = await incRes.json();
  renderIncidents();

  const services = await svcRes.json();
  el('services-grid').innerHTML = services
    .map(
      (s) => `
      <div class="svc-card">
        <h3>${esc(s.name)}</h3>
        <div class="svc-meta">tier: ${esc(s.tier)} · ${esc(s.status)} · ${esc(s.latencyMs)}ms</div>
        <div class="svc-meta">owner: ${esc(s.owner)}</div>
      </div>`
    )
    .join('');

  const env = await envRes.json();
  el('brand-title').textContent = env.configMap.APP_TITLE || 'VaultOps';
  el('cfg-list').innerHTML = Object.entries(env.configMap)
    .map(([k, v]) => `<div class="kv-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
    .join('');
  el('sec-list').innerHTML = Object.entries(env.secret)
    .map(([k, v]) => `<div class="kv-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
    .join('');
  el('events-body').innerHTML =
    env.taskEvents.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:#6b7280;">No Job/CronJob pings recorded yet.</td></tr>'
      : env.taskEvents
          .map(
            (e) => `<tr><td>${esc(e.id)}</td><td>${esc(e.source)}</td><td>${esc(e.task)}</td><td>${esc(e.pod)}</td><td>${esc(e.status)}</td><td>${esc(new Date(e.timestamp).toLocaleTimeString())}</td></tr>`
          )
          .join('');
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    el(`view-${btn.dataset.view}`).classList.add('active');
    el('page-title').textContent = btn.textContent.trim();
  });
});

el('severity-filter').addEventListener('change', renderIncidents);

document.querySelector('.board').addEventListener('click', async (e) => {
  const adv = e.target.closest('[data-adv]');
  if (adv) {
    await fetch(`/api/incidents/${encodeURIComponent(adv.dataset.adv)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: adv.dataset.next })
    });
    await refreshAll();
    return;
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    await fetch(`/api/incidents/${encodeURIComponent(del.dataset.del)}`, { method: 'DELETE' });
    await refreshAll();
  }
});

const closeModal = () => {
  el('modal').hidden = true;
  el('incident-form').reset();
};

el('new-incident-btn').addEventListener('click', () => { el('modal').hidden = false; });
el('close-modal').addEventListener('click', closeModal);
el('cancel-modal').addEventListener('click', closeModal);

el('incident-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: el('inc-title').value.trim(),
      severity: el('inc-sev').value,
      assignee: el('inc-assignee').value.trim()
    })
  });
  closeModal();
  await refreshAll();
});

refreshAll();
