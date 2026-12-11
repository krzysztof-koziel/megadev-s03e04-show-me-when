import { fetchIncidents, ack } from './api.js';

const board = document.querySelector('[data-testid="board"]');
const list = document.querySelector('[data-testid="incident-list"]');

const ackedIds = new Set();
const pendingAckIds = new Set();
let lastIncidentIds = null;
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

function renderRowAction(id) {
  if (ackedIds.has(id)) {
    return '<span data-testid="acked" class="acked">Acked</span>';
  }
  const disabled = pendingAckIds.has(id) ? ' disabled' : '';
  return `<button type="button" data-testid="ack" class="ack-btn"${disabled}>Ack</button>`;
}

function renderRow(incident) {
  const id = escapeHtml(incident.id);
  const sev = escapeHtml(incident.severity);
  const what = `${escapeHtml(incident.service)} · ${escapeHtml(incident.region)} · ${escapeHtml(incident.summary)}`;
  const iso = escapeHtml(incident.openedAt);
  const localTime = escapeHtml(formatLocalTime(incident.openedAt));
  return `<li data-testid="incident-row" data-id="${id}" class="row ${sev}">
    <span class="id">${id}</span>
    <span class="sev">${sev}</span>
    <span class="what">${what}</span>
    <time datetime="${iso}">${localTime}</time>
    <span class="action">${renderRowAction(incident.id)}</span>
  </li>`;
}

function removeLoader() {
  const loader = board.querySelector('[data-testid="loader"]');
  if (loader) loader.remove();
}

function syncEmptyState(isEmpty) {
  const existing = board.querySelector('[data-testid="empty"]');
  if (isEmpty && !existing) {
    const empty = document.createElement('p');
    empty.dataset.testid = 'empty';
    empty.className = 'empty';
    empty.textContent = 'No incidents tonight.';
    board.insertBefore(empty, list);
  } else if (!isEmpty && existing) {
    existing.remove();
  }
}

function render(incidents) {
  removeLoader();
  const nextIds = incidents.map((i) => i.id);
  const unchanged =
    lastIncidentIds !== null &&
    nextIds.length === lastIncidentIds.length &&
    nextIds.every((id, idx) => id === lastIncidentIds[idx]);

  syncEmptyState(incidents.length === 0);
  if (unchanged) return;

  lastIncidentIds = nextIds;
  // R1 + R4: newest incidents are rendered at the top of the list on each refresh.
  list.innerHTML = incidents.map(renderRow).join('');
}

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-testid="ack"]');
  if (!button) return;
  const row = button.closest('[data-testid="incident-row"]');
  if (!row) return;
  const id = row.dataset.id;
  if (!id || ackedIds.has(id) || pendingAckIds.has(id)) return;

  pendingAckIds.add(id);
  button.disabled = true;
  try {
    await ack(id);
    ackedIds.add(id);
    pendingAckIds.delete(id);
    const liveRow = list.querySelector(`[data-testid="incident-row"][data-id="${CSS.escape(id)}"]`);
    const actionSlot = liveRow?.querySelector('.action');
    if (actionSlot) {
      actionSlot.innerHTML = renderRowAction(id);
    }
  } catch (err) {
    pendingAckIds.delete(id);
    const liveBtn = list.querySelector(`[data-testid="incident-row"][data-id="${CSS.escape(id)}"] [data-testid="ack"]`);
    if (liveBtn) liveBtn.disabled = false;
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
