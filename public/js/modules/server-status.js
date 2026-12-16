import { $, esc } from '../utils.js';
import { fetchServerStatus } from '../services/api.js';

const POLL_INTERVAL_MS = 30_000;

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

export function initServerStatus(getState) {
  const dot = $('srv_dot');
  const label = $('srv_live_label');
  const countEl = $('srv_players_count');
  const toggleBtn = $('srv_players_btn');
  const panel = $('srv_players_panel');
  const listEl = $('srv_players_list');
  const checkedEl = $('srv_checked_at');
  const portEl = $('s_port');
  const refreshBtn = $('srv_refresh_btn');

  if (!dot || !label) return;

  let timer = null;
  let inFlight = false;

  function applyPortFromState() {
    const ip = String(getState()?.ip || '');
    const parts = ip.split(':');
    if (portEl) portEl.textContent = parts[1] || '25565';
  }

  function setCheckingState() {
    dot.className = 'dot-live';
    label.textContent = 'MEMERIKSA';
  }

  function renderStatus(data) {
    applyPortFromState();
    const timeText = formatTime(data?.checked_at || new Date().toISOString());
    if (checkedEl) checkedEl.textContent = `Diperiksa: ${timeText}`;

    const admDot = $('adm_srv_dot');
    const admLabel = $('adm_srv_label');
    const admPlayers = $('adm_srv_players');
    const admVer = $('adm_srv_ver');
    const admTime = $('adm_srv_time');
    if (admTime) admTime.textContent = timeText;

    if (!data || !data.ok || data.online === null) {
      dot.className = 'dot-live';
      label.textContent = 'TIDAK TERSEDIA';
      if (countEl) countEl.textContent = 'Tidak tersedia';
      if (listEl) {
        listEl.innerHTML = '<small style="color:var(--mut)">Data pemain sementara tidak tersedia.</small>';
      }
      if (admDot) admDot.className = 'dot-live';
      if (admLabel) admLabel.textContent = 'Tidak tersedia';
      if (admPlayers) admPlayers.textContent = '-';
      return;
    }

    if (portEl && data.port) portEl.textContent = String(data.port);

    if (data.online) {
      const online = Number(data.players?.online ?? 0);
      const max = Number(data.players?.max ?? 0);
      const names = Array.isArray(data.players?.list) ? data.players.list : [];

      dot.className = 'dot-live is-online';
      label.textContent = 'ONLINE';
      if (countEl) countEl.textContent = max > 0 ? `${online} / ${max}` : `${online}`;
      if ($('s3') && data.version) $('s3').textContent = data.version;

      if (listEl) {
        if (names.length > 0) {
          listEl.innerHTML = names
            .map(
              (name) =>
                `<span class="player-pill"><span class="dot-live is-online" aria-hidden="true"></span>${esc(name)}</span>`
            )
            .join('');
        } else if (online === 0) {
          listEl.innerHTML = '<small style="color:var(--mut)">Belum ada pemain yang sedang online.</small>';
        } else {
          listEl.innerHTML =
            '<small style="color:var(--mut)">Daftar nama pemain tidak diekspos oleh server saat ini.</small>';
        }
      }

      if (admDot) admDot.className = 'dot-live is-online';
      if (admLabel) admLabel.textContent = 'ONLINE';
      if (admPlayers) admPlayers.textContent = max > 0 ? `${online} / ${max}` : String(online);
      if (admVer && data.version) admVer.textContent = data.version;
    } else {
      dot.className = 'dot-live is-offline';
      label.textContent = 'OFFLINE';
      if (countEl) countEl.textContent = '0 / 0';
      if (listEl) {
        listEl.innerHTML = '<small style="color:var(--mut)">Server sedang offline.</small>';
      }
      if (admDot) admDot.className = 'dot-live is-offline';
      if (admLabel) admLabel.textContent = 'OFFLINE';
      if (admPlayers) admPlayers.textContent = '0';
    }
  }

  async function poll(force = false) {
    if (inFlight) return;
    inFlight = true;
    if (refreshBtn) refreshBtn.disabled = true;
    try {
      const { data } = await fetchServerStatus(force);
      renderStatus(data);
    } catch {
      renderStatus(null);
    } finally {
      inFlight = false;
      if (refreshBtn) refreshBtn.disabled = false;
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
      setCheckingState();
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

  applyPortFromState();
  setCheckingState();
  poll(false);
  startPolling();
}
