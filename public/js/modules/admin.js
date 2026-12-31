import { $, DATA_DIRI_LABELS, INTERVIEW_LABELS, KOMITMEN_LABELS, LEGACY_SUBMISSION_LABELS, SUBMISSION_LABELS, copyText, esc } from '../utils.js';
import {
  adminCheckSession,
  adminFetchConsoleStatus,
  adminSendConsoleCommand,
  adminDeleteSubmission,
  adminFetchAutoAcc,
  adminFetchSubmissions,
  adminSetAutoAcc,
  adminLogin,
  adminLogout,
  adminSaveConfig,
  adminUpdateSubmissionStatus
} from '../services/api.js';

const PANES = ['Inbox', 'Server', 'Pengumuman', 'Aturan', 'Kontak', 'Keamanan', 'Server Console', 'Ekspor'];

function statusColor(st) {
  return st === 'Diterima' ? 'var(--gr)' : st === 'Ditolak' ? 'var(--red)' : 'var(--gold)';
}

function whitelistMeta(x) {
  const ws = x.whitelist_status || '';
  const methodLabel = x.whitelist_method === 'api' ? 'Pterodactyl API' : x.whitelist_method === 'rcon' ? 'RCON' : '-';
  const map = {
    success: ['VERIFIED (BERHASIL)', 'var(--green)'],
    command_sent: ['COMMAND_SENT (MENUNGGU VERIFIKASI)', '#ffd24a'],
    pending: ['PENDING (DIPROSES)', '#ffd24a'],
    failed: ['FAILED (GAGAL)', 'var(--red)']
  };
  const [label, color] = map[ws] || ['BELUM DIPROSES', 'var(--mut)'];
  return { ws, label, color, methodLabel };
}

function readImageResized(file, max) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function initAdmin({ getState, defaultConfig, onRender, onReloadRemote }) {
  let pane = 'Inbox';
  let subs = [];
  let openId = '';
  let pendingDelId = '';
  let autoAccState = { enabled: false, whitelist_method: null, whitelist_configured: false, whitelist_error: null };

  const tb = $('tb');
  if (tb) {
    tb.innerHTML = PANES.map(
      (p) => `<button class="btn alt sm" data-pn="${p}">${p}</button>`
    ).join('');
    tb.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pn]');
      if (b) {
        pane = b.dataset.pn;
        fill();
        if (pane === 'Server Console') loadConsoleStatus();
      }
    });
  }

  function drawInbox() {
    const f = $('ib_f').value;
    const q = $('ib_q').value.toLowerCase();
    const list = subs.filter(
      (x) =>
        (f === 'Semua' || (x.status || 'Baru') === f) &&
        JSON.stringify(x).toLowerCase().includes(q)
    );
    const baruCount = subs.filter((x) => (x.status || 'Baru') === 'Baru').length;
    const diterimaCount = subs.filter((x) => x.status === 'Diterima').length;
    const ditolakCount = subs.filter((x) => x.status === 'Ditolak').length;
    if ($('stat_total')) $('stat_total').textContent = String(subs.length);
    if ($('stat_baru')) $('stat_baru').textContent = String(baruCount);
    if ($('stat_diterima')) $('stat_diterima').textContent = String(diterimaCount);
    if ($('stat_ditolak')) $('stat_ditolak').textContent = String(ditolakCount);
    $('ib_n').textContent = subs.length
      ? `${subs.length} pendaftaran · ${baruCount} baru`
      : 'Belum ada pendaftaran';

    $('ib_l').innerHTML = list.length
      ? list
          .map((x) => {
            const st = x.status || 'Baru';
            const delLabel = pendingDelId === String(x.id) ? 'Yakin hapus?' : 'Hapus';
            const dcInfo = x.discord_error
              ? `<div class="err" style="margin-top:6px">Discord gagal: ${esc(x.discord_error)}</div>`
              : x.last_notified_status === st && (st === 'Diterima' || st === 'Ditolak')
                ? `<small class="tag" style="display:block;margin-top:6px">Notifikasi Discord terkirim (${esc(st)})</small>`
                : '';
            const retryBtn = x.discord_error && (st === 'Diterima' || st === 'Ditolak')
              ? `<button class="btn alt sm" data-retry="${esc(x.id)}" type="button">Kirim ulang Discord</button>`
              : '';
            const wl = whitelistMeta(x);
            const showWlBox = st === 'Diterima' || Boolean(wl.ws);
            const wlBox = showWlBox
              ? `<div class="ex" style="margin-top:8px;border-left-color:${wl.color}"><b>Interview:</b> ${esc(st.toUpperCase())}${x.decision_source ? ` (${x.decision_source === 'auto' ? 'Otomatis' : 'Manual'})` : ''}<br><b>Whitelist:</b> <span style="color:${wl.color};font-weight:700">${esc(wl.label)}</span><br><b>Metode:</b> ${esc(wl.methodLabel)}<br><b>Username Minecraft:</b> ${esc(x.whitelist_username || x.nama_mc || '-')}${Number(x.whitelist_attempts || 0) > 0 ? `<br><b>Percobaan:</b> ${esc(x.whitelist_attempts)}` : ''}${x.whitelist_error ? `<div class="err" style="margin-top:4px">Pesan: ${esc(x.whitelist_error)}</div>` : ''}</div>`
              : '';
            const wlRetryBtn = st === 'Diterima' && wl.ws !== 'success' && wl.ws !== 'pending'
              ? `<button class="btn alt sm" data-wl-retry="${esc(x.id)}" type="button">Coba Ulang Whitelist</button>`
              : '';
            const legacyItems = LEGACY_SUBMISSION_LABELS.filter(([k]) => x[k] !== null && x[k] !== undefined && String(x[k]).trim() !== '');
            const legacyBlock = legacyItems.length
              ? `<details class="rule" style="margin-top:8px"><summary style="font-size:12px;color:var(--mut)">Riwayat Data Lama</summary><div class="bd">${legacyItems.map(([k, t]) => `<div><small style="color:var(--mut)">${t}</small><p style="color:var(--fg)">${esc(x[k])}</p></div>`).join('')}</div></details>`
              : '';
            const dataDiriHtml = `<div style="margin-bottom:4px"><small style="color:var(--red);font-weight:700;letter-spacing:.08em">DATA DIRI</small></div>` + DATA_DIRI_LABELS.map(([k, t]) => `<div><small style="color:var(--gold)">${t}</small><p style="color:var(--fg)">${esc(x[k] || '-')}</p></div>`).join('');
            const interviewHtml = `<div style="margin:10px 0 4px"><small style="color:var(--red);font-weight:700;letter-spacing:.08em">INTERVIEW</small></div>` + INTERVIEW_LABELS.map(([k, t]) => `<div><small style="color:var(--gold)">${t}</small><p style="color:var(--fg)">${esc(x[k] || '-')}</p></div>`).join('');
            const komitmenHtml = `<div style="margin:10px 0 4px"><small style="color:var(--red);font-weight:700;letter-spacing:.08em">KOMITMEN</small></div>` + KOMITMEN_LABELS.map(([k, t]) => `<div><small style="color:var(--gold)">${t}</small><p style="color:var(--fg)">${esc(x[k] || '-')}</p></div>`).join('');
            return `<details class="rule"${String(x.id) === String(openId) ? ' open' : ''} data-id="${esc(x.id)}"><summary>${esc(x.nama_mc || x.nama_rp || x.nama_irl || 'Tanpa nama')} <span class="st" style="background:${statusColor(st)}">${esc(st)}</span><br><small style="color:var(--mut);text-transform:none;font-family:Inter">${esc(new Date(x.created_at).toLocaleString('id-ID'))} · ${esc(x.kode || '')}</small></summary><div class="bd">${dataDiriHtml}${interviewHtml}${komitmenHtml}${legacyBlock}<label style="margin-top:6px"><b>Pesan singkat pengurus (opsional)</b><input data-note-input="${esc(x.id)}" maxlength="300" value="${esc(x.decision_note || '')}" placeholder="Contoh: Silakan cek channel #verifikasi di Discord"></label>${dcInfo}${wlBox}<div class="row" style="margin:6px 0 0"><button class="btn sm" data-st="Diterima" data-id="${esc(x.id)}" type="button">Terima</button><button class="btn alt sm" data-st="Ditolak" data-id="${esc(x.id)}" type="button">Tolak</button><button class="btn alt sm" data-st="Baru" data-id="${esc(x.id)}" type="button">Reset</button>${retryBtn}${wlRetryBtn}<button class="btn alt sm" data-cp="${esc(x.id)}" type="button">Salin</button><button class="btn alt sm" data-del="${esc(x.id)}" type="button" style="border-color:var(--red);color:var(--red)">${delLabel}</button></div></div></details>`;
          })
          .join('')
      : "<p style='margin-top:12px'>Tidak ada data.</p>";
  }

  function fill() {
    const s = getState();
    document.querySelectorAll('[data-p]').forEach((d) => {
      d.hidden = d.dataset.p !== pane;
    });
    document.querySelectorAll('#tb button').forEach((b) => {
      b.className = 'btn sm' + (b.dataset.pn === pane ? '' : ' alt');
    });
    $('a1').value = s.name;
    $('a2').value = s.status;
    $('a3').value = s.tag;
    $('a4').value = s.ip;
    $('a5').value = s.ver;
    $('a6').value = s.slot;
    $('a8').hidden = false;
    $('a8').src = s.logo;
    $('r1').value = s.rulesText;
    $('c1x').value = s.wa;
    $('c2x').value = s.discord;
    $('nl').innerHTML = s.ann.length
      ? s.ann
          .map(
            (a, i) =>
              `<div class="li"><span><b>${esc(a.t)}</b><br><small style="color:var(--mut)">${esc(a.d)}</small></span><button class="btn alt sm" data-d="${i}">Hapus</button></div>`
          )
          .join('')
      : 'Belum ada pengumuman.';
  }

  async function loadSubmissions() {
    $('ib_e').textContent = 'Memuat data dari database...';
    try {
      const { res, data } = await adminFetchSubmissions();
      if (res.status === 401) {
        leave();
        $('lg').showModal();
        return;
      }
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal memuat');
      subs = data.submissions || [];
      $('ib_e').textContent = subs.length ? '' : 'Belum ada pendaftaran masuk.';
      drawInbox();
    } catch (err) {
      $('ib_e').textContent = 'Gagal memuat: ' + err.message;
    }
  }

  async function saveConfig() {
    $('at2').textContent = 'Menyimpan ke database...';
    try {
      const { res, data } = await adminSaveConfig(getState());
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal menyimpan');
      $('at2').textContent = 'Tersimpan di database';
      $('warn').hidden = true;
      fill();
      onRender();
    } catch (err) {
      $('at2').textContent = 'Gagal menyimpan: ' + err.message;
    }
  }

  function renderAutoAccCard() {
    const on = Boolean(autoAccState.enabled);
    const badge = $('aa_badge');
    const stLbl = $('aa_state_label');
    const wlLbl = $('aa_wl_label');
    const mLbl = $('aa_method_label');
    const wlErr = $('aa_wl_err');
    const btn = $('aa_toggle_btn');
    if (!badge || !btn) return;

    badge.textContent = on ? 'AKTIF' : 'NONAKTIF';
    badge.style.background = on ? 'var(--gr)' : 'var(--sf2)';
    stLbl.textContent = on ? 'AKTIF' : 'NONAKTIF';
    wlLbl.textContent = on ? 'AKTIF' : 'NONAKTIF';

    const methodText = autoAccState.whitelist_method === 'api'
      ? 'PTERODACTYL API'
      : autoAccState.whitelist_method === 'rcon'
        ? 'RCON'
        : 'BELUM DIATUR';
    mLbl.textContent = methodText;

    if (wlErr) {
      if (autoAccState.whitelist_error) {
        wlErr.hidden = false;
        wlErr.textContent = autoAccState.whitelist_error;
      } else {
        wlErr.hidden = true;
        wlErr.textContent = '';
      }
    }

    btn.disabled = false;
    btn.className = on ? 'btn alt sm' : 'btn sm';
    btn.textContent = on ? 'Matikan AUTO ACC' : 'Aktifkan AUTO ACC';
  }

  async function loadAutoAcc() {
    const errEl = $('aa_err');
    try {
      if (errEl) errEl.textContent = '';
      const { res, data } = await adminFetchAutoAcc();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal memuat AUTO ACC');
      autoAccState = {
        enabled: Boolean(data.enabled),
        whitelist_method: data.whitelist_method || null,
        whitelist_configured: Boolean(data.whitelist_configured),
        whitelist_error: data.whitelist_error || null
      };
      renderAutoAccCard();
    } catch (err) {
      if (errEl) errEl.textContent = err.message;
    }
  }

  const aaToggleBtn = $('aa_toggle_btn');
  const aaDlg = $('aa_dlg');
  const aaCancel = $('aa_dlg_cancel');
  const aaConfirm = $('aa_dlg_confirm');
  let pendingAutoAccTarget = false;

  if (aaToggleBtn && aaDlg) {
    aaToggleBtn.addEventListener('click', () => {
      pendingAutoAccTarget = !autoAccState.enabled;
      if (pendingAutoAccTarget) {
        $('aa_dlg_title').textContent = 'Aktifkan AUTO ACC';
        $('aa_dlg_body').textContent =
          'Apakah Anda yakin ingin mengaktifkan AUTO ACC?\n\nJika diaktifkan, pendaftar yang memenuhi kriteria akan diterima secara otomatis dan langsung diproses ke whitelist server Minecraft.\n\nPastikan konfigurasi whitelist sudah benar.';
        aaConfirm.textContent = 'AKTIFKAN AUTO ACC';
        aaConfirm.className = 'btn sm';
      } else {
        $('aa_dlg_title').textContent = 'Matikan AUTO ACC';
        $('aa_dlg_body').textContent =
          'Apakah Anda yakin ingin menonaktifkan AUTO ACC?\n\nSetelah dimatikan, penerimaan pendaftar kembali dilakukan secara manual dan Auto Whitelist tidak akan berjalan otomatis.';
        aaConfirm.textContent = 'MATIKAN AUTO ACC';
        aaConfirm.className = 'btn alt sm';
      }
      aaDlg.showModal();
    });
  }
  if (aaCancel && aaDlg) aaCancel.addEventListener('click', () => aaDlg.close());
  if (aaConfirm && aaDlg) {
    aaConfirm.addEventListener('click', async () => {
      aaConfirm.disabled = true;
      const errEl = $('aa_err');
      try {
        if (errEl) errEl.textContent = '';
        const { res, data } = await adminSetAutoAcc(pendingAutoAccTarget);
        if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal menyimpan AUTO ACC');
        autoAccState = {
          enabled: Boolean(data.enabled),
          whitelist_method: data.whitelist_method || null,
          whitelist_configured: Boolean(data.whitelist_configured),
          whitelist_error: data.whitelist_error || null
        };
        renderAutoAccCard();
        $('at2').textContent = autoAccState.enabled ? 'AUTO ACC AKTIF' : 'AUTO ACC NONAKTIF';
        aaDlg.close();
      } catch (err) {
        if (errEl) errEl.textContent = err.message;
        aaDlg.close();
      } finally {
        aaConfirm.disabled = false;
      }
    });
  }

  const DANGEROUS_CMD_RE = /^(stop|restart|op|deop|ban|ban-ip|pardon|whitelist\s+off|kill\s+@a|kick\s+@a)(\s|$)/i;
  let consoleSending = false;
  let consoleToastTimer = null;
  let pendingConsoleCmd = '';

  function showConsoleToast(message, type = 'info') {
    const el = $('con_toast');
    if (!el) return;
    if (consoleToastTimer) clearTimeout(consoleToastTimer);
    el.textContent = message || '';
    el.className = 'console-toast' + (type === 'ok' ? ' is-ok' : type === 'err' ? ' is-err' : '');
    if (message) {
      consoleToastTimer = setTimeout(() => {
        el.textContent = '';
        el.className = 'console-toast';
      }, 5000);
    }
  }

  function renderConsoleStatus({ connected, configured, method }) {
    const stWrap = $('con_status');
    const stLabel = $('con_status_label');
    const mEl = $('con_method');
    if (!stWrap || !stLabel || !mEl) return;

    stWrap.className = 'console-status ' + (connected ? 'is-connected' : 'is-disconnected');
    stLabel.textContent = connected
      ? 'CONNECTED'
      : configured
        ? 'DISCONNECTED'
        : 'NOT CONFIGURED';
    mEl.textContent = method === 'api' ? 'Pterodactyl API' : method === 'rcon' ? 'RCON' : 'BELUM DIATUR';
  }

  async function loadConsoleStatus() {
    const stLabel = $('con_status_label');
    if (stLabel) stLabel.textContent = 'CHECKING';
    try {
      const { res, data } = await adminFetchConsoleStatus();
      if (res.status === 401) {
        leave();
        $('lg').showModal();
        return;
      }
      renderConsoleStatus({
        connected: Boolean(data.connected),
        configured: Boolean(data.configured),
        method: data.method || null
      });
      if (!data.connected && data.message) {
        showConsoleToast(data.message, 'err');
      }
    } catch {
      renderConsoleStatus({ connected: false, configured: true, method: null });
      showConsoleToast('Koneksi server terputus.', 'err');
    }
  }

  async function executeConsoleCommand(rawCommand) {
    if (consoleSending) return;
    const sendBtn = $('con_send');
    const inputEl = $('con_input');
    consoleSending = true;
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = 'LOADING...';
    }
    try {
      const { res, data } = await adminSendConsoleCommand(rawCommand);
      if (res.status === 401) {
        leave();
        $('lg').showModal();
        return;
      }
      if (res.ok && data.ok) {
        if (inputEl) inputEl.value = '';
        showConsoleToast(data.message || 'Command berhasil dikirim.', 'ok');
        renderConsoleStatus({
          connected: true,
          configured: true,
          method: data.method || null
        });
      } else {
        showConsoleToast(data.error || 'Gagal mengirim command.', 'err');
      }
    } catch {
      showConsoleToast('Koneksi server terputus.', 'err');
    } finally {
      consoleSending = false;
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'SEND';
      }
    }
  }

  const conForm = $('con_form');
  const conDlg = $('con_dlg');
  const conCancel = $('con_dlg_cancel');
  const conConfirm = $('con_dlg_confirm');

  if (conForm) {
    conForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (consoleSending) return;
      const inputEl = $('con_input');
      const raw = (inputEl?.value || '').trim();
      if (!raw) {
        showConsoleToast('Command tidak valid.', 'err');
        return;
      }
      const normalized = raw.startsWith('/') ? raw.slice(1).trim() : raw;
      if (!normalized) {
        showConsoleToast('Command tidak valid.', 'err');
        return;
      }
      if (DANGEROUS_CMD_RE.test(normalized) && conDlg) {
        pendingConsoleCmd = normalized;
        $('con_dlg_body').textContent = `Perintah ini berpotensi memengaruhi seluruh server atau akses pemain.\n\nKirim command: ${normalized}?`;
        conDlg.showModal();
        return;
      }
      executeConsoleCommand(normalized);
    });
  }
  if (conCancel && conDlg) {
    conCancel.addEventListener('click', () => {
      pendingConsoleCmd = '';
      conDlg.close();
    });
  }
  if (conConfirm && conDlg) {
    conConfirm.addEventListener('click', () => {
      const cmd = pendingConsoleCmd;
      pendingConsoleCmd = '';
      conDlg.close();
      if (cmd) executeConsoleCommand(cmd);
    });
  }

  async function enter() {
    $('adm').hidden = false;
    $('at2').textContent = 'Terhubung ke database';
    fill();
    await Promise.all([loadAutoAcc(), loadSubmissions(), loadConsoleStatus()]);
  }

  function leave() {
    $('adm').hidden = true;
    onRender();
    history.replaceState(null, '', '#');
  }

  async function route() {
    if (location.hash !== '#admin') return;
    try {
      const { data } = await adminCheckSession();
      if (data.authenticated) {
        enter();
        return;
      }
    } catch {}
    $('lg').showModal();
  }

  $('ib_q').addEventListener('input', drawInbox);
  $('ib_f').addEventListener('change', drawInbox);
  $('ib_go').addEventListener('click', loadSubmissions);

  $('ib_l').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-st],[data-cp],[data-del],[data-retry],[data-wl-retry]');
    if (!b) return;
    const id = b.dataset.id || b.dataset.cp || b.dataset.del || b.dataset.retry || b.dataset.wlRetry;
    openId = id;

    if (b.dataset.cp) {
      const x = subs.find((y) => String(y.id) === String(id));
      if (x) {
        copyText(SUBMISSION_LABELS.map(([k, t]) => `${t}: ${x[k] || '-'}`).join('\n'))
          .then(() => {
            b.textContent = 'Tersalin';
          })
          .catch(() => {});
      }
      return;
    }

    if (b.dataset.del) {
      if (pendingDelId !== String(id)) {
        pendingDelId = String(id);
        drawInbox();
        return;
      }
      pendingDelId = '';
      try {
        const { res, data } = await adminDeleteSubmission(id);
        if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal menghapus');
        subs = subs.filter((y) => String(y.id) !== String(id));
        $('at2').textContent = 'Pendaftaran dihapus';
        drawInbox();
      } catch (err) {
        $('ib_e').textContent = err.message;
      }
      return;
    }

    if (b.dataset.st || b.dataset.retry || b.dataset.wlRetry) {
      const target = subs.find((y) => String(y.id) === String(id));
      const nextStatus = b.dataset.st || target?.status || 'Baru';
      const noteEl = $('ib_l').querySelector(`[data-note-input="${id}"]`);
      const decisionNote = noteEl ? noteEl.value : undefined;
      try {
        $('ib_e').textContent = '';
        const { res, data } = await adminUpdateSubmissionStatus(id, nextStatus, {
          decision_note: b.dataset.wlRetry ? undefined : decisionNote,
          retry_discord: Boolean(b.dataset.retry),
          retry_whitelist: Boolean(b.dataset.wlRetry)
        });
        if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengubah status');
        if (target && data.submission) {
          Object.assign(target, data.submission);
        }
        const wlRes = data.whitelist;
        if (b.dataset.wlRetry) {
          if (wlRes?.status === 'success') {
            $('at2').textContent = 'Whitelist berhasil';
          } else if (wlRes?.status === 'command_sent') {
            $('at2').textContent = 'Perintah whitelist terkirim (menunggu verifikasi)';
          } else {
            $('at2').textContent = 'Whitelist gagal';
            $('ib_e').textContent = 'Whitelist gagal: ' + (wlRes?.error || 'Terjadi kesalahan.');
          }
        } else if (wlRes && !wlRes.skipped && wlRes.status === 'failed') {
          $('at2').textContent = 'Status tersimpan (whitelist gagal)';
          $('ib_e').textContent = 'Status interview tetap tersimpan, tetapi whitelist gagal: ' + (wlRes.error || 'Terjadi kesalahan.');
        } else if (data.discord?.sent) {
          $('at2').textContent = wlRes?.status === 'success'
            ? 'Diterima, Discord terkirim & whitelist berhasil'
            : wlRes?.status === 'command_sent'
              ? 'Diterima, Discord terkirim & perintah whitelist terkirim'
              : 'Status diperbarui & terkirim ke Discord';
        } else if (data.discord && !data.discord.skipped && data.discord.error) {
          $('at2').textContent = 'Status tersimpan (Discord gagal)';
          $('ib_e').textContent = 'Status tersimpan di database, tetapi notifikasi Discord gagal: ' + data.discord.error;
        } else {
          $('at2').textContent = 'Status diperbarui';
        }
        drawInbox();
      } catch (err) {
        $('ib_e').textContent = err.message;
      }
    }
  });

  $('ib_csv').addEventListener('click', () => {
    if (!subs.length) return;
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Waktu', 'Kode', 'Status', ...SUBMISSION_LABELS.map((x) => x[1])].map(q).join(',')];
    subs.forEach((x) => {
      rows.push(
        [x.created_at, x.kode || '', x.status || 'Baru', ...SUBMISSION_LABELS.map(([k]) => x[k] || '')]
          .map(q)
          .join(',')
      );
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'pendaftaran-imperial-hardcore.csv';
    a.click();
  });

  $('tf').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = getState();
    s.name = $('a1').value.trim() || defaultConfig.name;
    s.status = $('a2').value;
    s.tag = $('a3').value;
    s.ip = $('a4').value.trim();
    s.ver = $('a5').value.trim();
    s.slot = $('a6').value.trim();
    saveConfig();
  });

  $('a7').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) {
      getState().logo = await readImageResized(f, 256);
      saveConfig();
    }
  });

  $('a9').addEventListener('click', () => {
    getState().logo = defaultConfig.logo;
    saveConfig();
  });

  $('nf').addEventListener('submit', (e) => {
    e.preventDefault();
    getState().ann.unshift({
      t: $('n1').value.trim(),
      x: $('n2').value.trim(),
      d: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      })
    });
    $('nf').reset();
    saveConfig();
  });

  $('nl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (b) {
      getState().ann.splice(+b.dataset.d, 1);
      saveConfig();
    }
  });

  $('rf').addEventListener('submit', (e) => {
    e.preventDefault();
    getState().rulesText = $('r1').value;
    saveConfig();
  });

  $('cf').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = getState();
    s.wa = $('c1x').value.replace(/\D/g, '');
    s.discord = $('c2x').value.trim();
    saveConfig();
  });

  $('e1').addEventListener('click', () => {
    onReloadRemote().then(() => {
      $('at2').textContent = 'Konfigurasi dimuat ulang';
      fill();
    });
  });

  $('e2').addEventListener('click', () => {
    copyText(JSON.stringify(getState(), null, 2))
      .then(() => {
        $('e2').textContent = 'Tersalin';
      })
      .catch(() => {});
  });

  $('out').addEventListener('click', async () => {
    try {
      await adminLogout();
    } catch {}
    leave();
  });

  $('lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('le').textContent = '';
    try {
      const { res, data } = await adminLogin($('pw').value);
      if (res.ok && data.ok) {
        $('lg').close();
        $('pw').value = '';
        $('le').textContent = '';
        enter();
      } else {
        $('le').textContent = data.error || 'Password salah.';
      }
    } catch {
      $('le').textContent = 'Gagal menghubungi server.';
    }
  });

  $('lc').addEventListener('click', () => {
    $('lg').close();
    history.replaceState(null, '', '#');
  });

  window.addEventListener('hashchange', route);
  route();
}
