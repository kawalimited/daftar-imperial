import { $, esc } from '../utils.js';

export function renderRules(state) {
  const ru = $('ru');
  const rq = $('rq');
  if (!ru) return;

  const q = (rq?.value || '').toLowerCase();
  let h = '';
  let cur = null;
  let first = true;
  const out = [];

  const flush = () => {
    if (cur) out.push(cur);
    cur = null;
  };

  (state.rulesText || '').split('\n').forEach((rawLine) => {
    const l = rawLine.trim();
    if (!l) return;
    if (l.startsWith('## ')) {
      flush();
      cur = { t: l.slice(3), p: [], u: [], ex: '', sk: '' };
    } else if (l.startsWith('# ')) {
      flush();
      out.push({ ch: l.slice(2) });
    } else if (!cur) {
      return;
    } else if (l.startsWith('- ')) {
      cur.u.push(l.slice(2));
    } else if (/^Contoh:/i.test(l)) {
      cur.ex = l.replace(/^Contoh:\s*/i, '');
    } else if (/^Sanksi:/i.test(l)) {
      cur.sk = l.replace(/^Sanksi:\s*/i, '');
    } else {
      cur.p.push(l);
    }
  });
  flush();

  let pend = null;
  out.forEach((o) => {
    if (o.ch) {
      pend = o.ch;
      return;
    }
    const txt = JSON.stringify(o).toLowerCase();
    if (q && !txt.includes(q)) return;
    if (pend) {
      h += `<h3 class="chap">${esc(pend)}</h3>`;
      pend = null;
    }
    h += `<details class="rule"${q || first ? ' open' : ''}><summary>${esc(o.t)}</summary><div class="bd">${o.p.map((x) => `<p>${esc(x)}</p>`).join('')}${o.u.length ? `<ul>${o.u.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${o.ex ? `<div class="ex"><b>Contoh pelanggaran:</b> ${esc(o.ex)}</div>` : ''}${o.sk ? `<div class="sk"><b>Sanksi:</b> ${esc(o.sk)}</div>` : ''}</div></details>`;
    first = false;
  });

  ru.innerHTML = h || '<p>Rules tidak ditemukan.</p>';
}

export function initRules(getState) {
  const rq = $('rq');
  if (rq) {
    rq.addEventListener('input', () => renderRules(getState()));
  }
  renderRules(getState());
}
