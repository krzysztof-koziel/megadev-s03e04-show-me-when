import { fetchIncidents, ack } from './api.js';

const board = document.querySelector('[data-testid="board"]');
const listPane = board.querySelector('.list-pane');
const list = document.querySelector('[data-testid="incident-list"]');
const panelSlot = board.querySelector('.panel-slot');

const incidentsById = new Map();
const rowsById = new Map();
const ackedIds = new Set();
const pendingAckIds = new Set();
let selectedId = null;
let inFlight = false;

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function formatLocalTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso ?? '');
  return timeFormatter.format(date);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createRowElement(incident) {
  const li = document.createElement('li');
  li.dataset.testid = 'incident-row';
  li.dataset.id = incident.id;
  li.className = `row ${incident.severity}`;
  li.tabIndex = 0;

  const idSpan = document.createElement('span');
  idSpan.className = 'id';
  idSpan.textContent = incident.id;

  const sevSpan = document.createElement('span');
  sevSpan.className = 'sev';
  sevSpan.textContent = incident.severity;

  const whatSpan = document.createElement('span');
  whatSpan.className = 'what';
  whatSpan.textContent = `${incident.service} · ${incident.region} · ${incident.summary}`;

  const timeEl = document.createElement('time');
  timeEl.dateTime = incident.openedAt;
  timeEl.textContent = formatLocalTime(incident.openedAt);

  const statusSpan = document.createElement('span');
  statusSpan.className = 'action';
  if (ackedIds.has(incident.id)) {
    const badge = document.createElement('span');
    badge.dataset.testid = 'acked';
    badge.className = 'acked';
    badge.textContent = 'Acked';
    statusSpan.appendChild(badge);
  }

  li.append(idSpan, sevSpan, whatSpan, timeEl, statusSpan);
  return li;
}

function updateRowSelection() {
  for (const [id, li] of rowsById.entries()) {
    li.classList.toggle('selected', id === selectedId);
  }
}

function markRowAcked(id) {
  const li = rowsById.get(id);
  if (!li) return;
  const statusSpan = li.querySelector('.action');
  if (!statusSpan || statusSpan.querySelector('[data-testid="acked"]')) return;
  const badge = document.createElement('span');
  badge.dataset.testid = 'acked';
  badge.className = 'acked';
  badge.textContent = 'Acked';
  statusSpan.replaceChildren(badge);
}

function renderPanel() {
  if (!selectedId || !incidentsById.has(selectedId)) {
    panelSlot.replaceChildren();
    return;
  }

  const incident = incidentsById.get(selectedId);
  const isAcked = ackedIds.has(incident.id);
  const isPending = pendingAckIds.has(incident.id);

  const panel = document.createElement('aside');
  panel.dataset.testid = 'incident-panel';
  panel.dataset.id = incident.id;
  panel.className = `panel ${incident.severity}`;
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <h2 class="panel-id">${escapeHtml(incident.id)}</h2>
        <span class="panel-sev">${escapeHtml(incident.severity)}</span>
      </div>
      <button type="button" class="panel-close" aria-label="Close panel">×</button>
    </div>
    <dl class="panel-meta">
      <div><dt>Service</dt><dd>${escapeHtml(incident.service)}</dd></div>
      <div><dt>Region</dt><dd>${escapeHtml(incident.region)}</dd></div>
      <div><dt>Opened</dt><dd><time datetime="${escapeHtml(incident.openedAt)}">${escapeHtml(formatLocalTime(incident.openedAt))}</time></dd></div>
    </dl>
    <p class="panel-summary">${escapeHtml(incident.summary)}</p>
    <div class="panel-actions">
      ${
        isAcked
          ? '<span class="acked">Acked</span>'
          : `<button type="button" data-testid="panel-ack" class="ack-btn"${isPending ? ' disabled' : ''}>Ack ${escapeHtml(incident.id)}</button>`
      }
    </div>
  `;

  panelSlot.replaceChildren(panel);
}

function removeLoader() {
  const loader = listPane.querySelector('[data-testid="loader"]');
  if (loader) loader.remove();
}

function syncEmptyState(isEmpty) {
  const existing = listPane.querySelector('[data-testid="empty"]');
  if (isEmpty && !existing) {
    const empty = document.createElement('p');
    empty.dataset.testid = 'empty';
    empty.className = 'empty';
    empty.textContent = 'No incidents tonight.';
    listPane.insertBefore(empty, list);
  } else if (!isEmpty && existing) {
    existing.remove();
  }
}

function render(incidents) {
  removeLoader();
  syncEmptyState(incidents.length === 0);

  // Incrementally insert newly arrived incidents at the top without removing existing rows.
  for (let idx = incidents.length - 1; idx >= 0; idx -= 1) {
    const incident = incidents[idx];
    incidentsById.set(incident.id, incident);
    if (!rowsById.has(incident.id)) {
      const li = createRowElement(incident);
      rowsById.set(incident.id, li);
      const nextIncident = incidents[idx + 1];
      const nextRow = nextIncident ? rowsById.get(nextIncident.id) : null;
      if (nextRow && nextRow.parentElement === list) {
        list.insertBefore(li, nextRow);
      } else {
        list.appendChild(li);
      }
    }
  }

  updateRowSelection();
}

function selectIncident(id) {
  if (!id || !incidentsById.has(id)) return;
  selectedId = id;
  updateRowSelection();
  renderPanel();
}

list.addEventListener('click', (event) => {
  const row = event.target.closest('[data-testid="incident-row"]');
  if (!row) return;
  selectIncident(row.dataset.id);
});

list.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const row = event.target.closest('[data-testid="incident-row"]');
  if (!row) return;
  event.preventDefault();
  selectIncident(row.dataset.id);
});

panelSlot.addEventListener('click', async (event) => {
  if (event.target.closest('.panel-close')) {
    selectedId = null;
    updateRowSelection();
    renderPanel();
    return;
  }

  const button = event.target.closest('[data-testid="panel-ack"]');
  if (!button) return;
  const panel = button.closest('[data-testid="incident-panel"]');
  const id = panel?.dataset.id;
  if (!id || ackedIds.has(id) || pendingAckIds.has(id)) return;

  pendingAckIds.add(id);
  button.disabled = true;
  try {
    await ack(id);
    ackedIds.add(id);
    pendingAckIds.delete(id);
    markRowAcked(id);
    if (selectedId === id) renderPanel();
  } catch (err) {
    pendingAckIds.delete(id);
    if (selectedId === id) renderPanel();
    console.error('ack failed', id, err);
  }
});

async function refresh() {
  if (inFlight) return;
  inFlight = true;
  try {
    const page = await fetchIncidents();
    render(page.incidents ?? []);
  } catch (err) {
    console.error('refresh failed', err);
  } finally {
    inFlight = false;
  }
}

await refresh();
setInterval(refresh, 2000);
