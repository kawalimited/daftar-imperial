import { $ } from '../utils.js';
import { fetchServerStatus } from '../services/api.js';

const POLL_INTERVAL_MS = 30_000;
const SERVER_VERSION_FALLBACK = 'Paper 1.20 - 26.3';

const playerCollator = new Intl.Collator('en', {
  sensitivity: 'base',
  numeric: true
});

export function sortPlayerNames(rawNames) {
  if (!Array.isArray(rawNames)) return [];
  const seen = new Set();
  const unique = [];
  for (const entry of rawNames) {
    const name = String(entry ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique.sort((a, b) => playerCollator.compare(a, b));
}

function formatTime(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '-';
  }
}

export function renderPlayerList(container, sortedNames, { state, onlineCount }) {
  if (!container) return;
  const scrollBox = container.parentElement;
  const prevScrollTop = scrollBox ? scrollBox.scrollTop : 0;
  const signature = `${state}|${onlineCount}|${sortedNames.join(',')}`;
  if (container.dataset.sig === signature && state === 'online') {
    return;
  }
  container.dataset.sig = signature;
  container.textContent = '';

  if (state === 'loading') {
    const msg = document.createElement('div');
    msg.className = 'players-empty';
    msg.textContent = 'Memuat daftar pemain...';
    container.appendChild(msg);
    return;
  }

  if (state === 'offline') {
    const msg = document.createElement('div');
    msg.className = 'players-empty';
    msg.textContent = 'Daftar pemain tidak tersedia karena server offline.';
    container.appendChild(msg);
    return;
  }

  if (state === 'error') {
    const msg = document.createElement('div');
    msg.className = 'players-empty';
    msg.textContent = 'Data pemain sementara tidak tersedia.';
    container.appendChild(msg);
    return;
  }

  if (sortedNames.length === 0) {
    const msg = document.createElement('div');
    msg.className = 'players-empty';
    msg.textContent =
      onlineCount > 0
        ? 'Daftar nama pemain tidak diekspos oleh server saat ini.'
        : 'Belum ada pemain online';
    container.appendChild(msg);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const name of sortedNames) {
    const item = document.createElement('div');
    item.className = 'player-item';
    item.title = name;

    const dot = document.createElement('span');
    dot.className = 'player-dot';
    dot.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'player-name';
    label.textContent = name;

    item.appendChild(dot);
    item.appendChild(label);
    frag.appendChild(item);
  }
  if (onlineCount > sortedNames.length) {
    const note = document.createElement('div');
    note.className = 'players-note';
    note.textContent = `Menampilkan ${sortedNames.length} dari ${onlineCount} pemain online (batas sample publik server).`;
    frag.appendChild(note);
  }
  container.appendChild(frag);
  if (scrollBox) {
    scrollBox.scrollTop = Math.min(prevScrollTop, scrollBox.scrollHeight);
  }
}

export function initServerStatus(getState) {
  const pill = $('srv_pill');
  const dot = $('srv_dot');
  const label = $('srv_live_label');
  const countEl = $('srv_players_count');
  const toggleBtn = $('srv_players_btn');
  const panel = $('srv_players_panel');
  const listEl = $('srv_players_list');
  const checkedEl = $('srv_checked_at');
  const portEl = $('s_port');
  const verEl = $('s3');
  const refreshBtn = $('srv_refresh_btn');

  if (!dot || !label) return;

  let timer = null;
  let inFlight = false;

  function getSafeServerVersion() {
    const raw = String(getState()?.ver || '').trim();
    if (!raw || raw.toLowerCase() === 'java edition') return SERVER_VERSION_FALLBACK;
    return raw;
  }

  function applyConfigFields() {
    const st = getState() || {};
    const ip = String(st.ip || '');
    const parts = ip.split(':');
    if (portEl) portEl.textContent = parts[1] || '25565';
    if (verEl) verEl.textContent = getSafeServerVersion();
  }

  function setCheckingState() {
    if (pill) pill.className = 'live-pill';
    dot.className = 'dot-live';
    label.textContent = 'CHECKING';
    renderPlayerList(listEl, [], { state: 'loading', onlineCount: 0 });
  }

  function renderStatus(data) {
    applyConfigFields();
    const configuredVer = getSafeServerVersion();
    const timeText = formatTime(data?.checked_at || new Date().toISOString());
    if (checkedEl) checkedEl.textContent = `Diperiksa: ${timeText}`;

    const admDot = $('adm_srv_dot');
    const admLabel = $('adm_srv_label');
    const admPlayers = $('adm_srv_players');
    const admVer = $('adm_srv_ver');
    const admTime = $('adm_srv_time');
    if (admTime) admTime.textContent = timeText;
    if (admVer) admVer.textContent = configuredVer;

    if (!data || !data.ok || data.online === null) {
      if (pill) pill.className = 'live-pill';
      dot.className = 'dot-live';
      label.textContent = 'TIDAK TERSEDIA';
      if (countEl) countEl.textContent = '-';
      renderPlayerList(listEl, [], { state: 'error', onlineCount: 0 });
      if (admDot) admDot.className = 'dot-live';
      if (admLabel) admLabel.textContent = 'Tidak tersedia';
      if (admPlayers) admPlayers.textContent = '-';
      return;
    }

    if (portEl && data.port) portEl.textContent = String(data.port);

    if (data.online) {
      const online = Number(data.players?.online ?? 0);
      const max = Number(data.players?.max ?? 0);
      const sortedNames = sortPlayerNames(data.players?.list || []);

      if (pill) pill.className = 'live-pill is-online';
      dot.className = 'dot-live is-online';
      label.textContent = 'ONLINE';
      if (countEl) countEl.textContent = max > 0 ? `${online} / ${max}` : `${online}`;
      renderPlayerList(listEl, sortedNames, { state: 'online', onlineCount: online });

      if (admDot) admDot.className = 'dot-live is-online';
      if (admLabel) admLabel.textContent = 'ONLINE';
      if (admPlayers) admPlayers.textContent = max > 0 ? `${online} / ${max}` : String(online);
    } else {
      if (pill) pill.className = 'live-pill is-offline';
      dot.className = 'dot-live is-offline';
      label.textContent = 'OFFLINE';
      if (countEl) countEl.textContent = '0 / 0';
      renderPlayerList(listEl, [], { state: 'offline', onlineCount: 0 });

      if (admDot) admDot.className = 'dot-live is-offline';
      if (admLabel) admLabel.textContent = 'OFFLINE';
      if (admPlayers) admPlayers.textContent = '0';
    }
  }

  async function poll(force = false) {
    if (inFlight) return;
    inFlight = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'Memuat...';
    }
    try {
      const { data } = await fetchServerStatus(force);
      renderStatus(data);
    } catch {
      renderStatus(null);
    } finally {
      inFlight = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = 'Refresh';
      }
    }
  }

  if (toggleBtn && panel) {
    toggleBtn.addEventListener('click', () => {
      const nextOpen = panel.hidden;
      panel.hidden = !nextOpen;
      toggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      if (inFlight) return;
      poll(true);
    });
  }

  function startPolling() {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (!document.hidden) poll(false);
    }, POLL_INTERVAL_MS);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) poll(false);
  });

  applyConfigFields();
  setCheckingState();
  poll(false);
  startPolling();
}
