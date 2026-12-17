import { $, STATUS_BADGES, copyText, esc } from '../utils.js';
import { renderRules } from './rules.js';

export function renderSite(state) {
  document.title = `Join ${state.name} | Java Edition`;
  const br = $('br');
  if (br) {
    br.innerHTML = `<img src="${esc(state.logo)}" alt="Logo ${esc(state.name)}"><span>${esc(state.name)}</span>`;
  }
  if ($('ci')) $('ci').src = state.logo;
  if ($('cn2')) $('cn2').textContent = state.name;
  if ($('hn')) $('hn').textContent = state.name;
  if ($('ht')) $('ht').textContent = state.tag;

  const [label, color] = STATUS_BADGES[state.status] || STATUS_BADGES.open;
  if ($('s1')) {
    $('s1').textContent = label;
    $('s1').style.background = color;
  }

  const ipParts = String(state.ip || '').split(':');
  if ($('s2')) $('s2').textContent = state.ip || 'Segera diumumkan';
  if ($('s_port')) $('s_port').textContent = ipParts[1] || '25565';
  const rawVer = String(state.ver || '').trim();
  const displayVer = !rawVer || rawVer.toLowerCase() === 'java edition' ? 'Paper 1.20 - 26.3' : rawVer;
  if ($('s3')) $('s3').textContent = displayVer;
  if ($('adm_srv_ver')) $('adm_srv_ver').textContent = displayVer;
  if ($('s4')) $('s4').textContent = state.slot || '-';
  if ($('cip')) $('cip').hidden = !state.ip;

  if ($('info')) $('info').hidden = !state.ann?.length;
  if ($('an')) {
    $('an').innerHTML = (state.ann || [])
      .map(
        (a) =>
          `<div class="li" style="display:block"><small class="tag">${esc(a.d)}</small><h3>${esc(a.t)}</h3><p style="margin:4px 0 0">${esc(a.x)}</p></div>`
      )
      .join('');
  }

  // Update Community cards (Discord & WhatsApp)
  const dcBtn = $('comm_dc_btn');
  const dcNote = $('comm_dc_note');
  if (dcBtn) {
    if (state.discord) {
      dcBtn.href = state.discord;
      dcBtn.hidden = false;
      if (dcNote) dcNote.textContent = 'Gabung ke server Discord resmi untuk pengumuman, roleplay, dan bantuan pengurus.';
    } else {
      dcBtn.hidden = true;
      if (dcNote) dcNote.textContent = 'Link Discord belum diatur oleh pengurus.';
    }
  }

  const waBtn = $('comm_wa_btn');
  const waNote = $('comm_wa_note');
  if (waBtn) {
    if (state.wa) {
      waBtn.href = `https://wa.me/${state.wa}`;
      waBtn.hidden = false;
      if (waNote) waNote.textContent = 'Hubungi pengurus atau koordinasi komunitas melalui WhatsApp resmi.';
    } else {
      waBtn.hidden = true;
      if (waNote) waNote.textContent = 'Kontak WhatsApp belum diatur oleh pengurus.';
    }
  }

  renderRules(state);

  const isOpen = state.status === 'open';
  if ($('fn')) {
    $('fn').textContent = isOpen
      ? 'Isi dengan jujur. Kolom bertanda * wajib diisi.'
      : 'Pendaftaran sedang tidak dibuka. Cek pengumuman untuk jadwal berikutnya.';
  }
  if ($('sb')) $('sb').disabled = !isOpen;

  // Sync structured footer dynamically without replacing its layout
  if ($('ft_logo')) $('ft_logo').src = state.logo;
  if ($('ft_name')) $('ft_name').textContent = state.name;
  if ($('ft_copy_name')) $('ft_copy_name').textContent = state.name;
  if ($('ft_dc_link')) {
    $('ft_dc_link').hidden = !state.discord;
    if (state.discord) $('ft_dc_link').href = state.discord;
  }
  if ($('ft_wa_link')) {
    $('ft_wa_link').hidden = !state.wa;
    if (state.wa) $('ft_wa_link').href = `https://wa.me/${state.wa}`;
  }
}

export function initNavigation(getState) {
  const cip = $('cip');
  if (cip) {
    cip.addEventListener('click', () => {
      const ip = getState().ip;
      if (!ip) return;
      copyText(ip)
        .then(() => {
          cip.textContent = 'Tersalin';
          setTimeout(() => {
            cip.textContent = 'Salin IP';
          }, 1500);
        })
        .catch(() => {});
    });
  }

  const toggle = $('nav_toggle');
  const menu = $('nav_menu');
  if (toggle && menu) {
    toggle.addEventListener('click', () => {
      const next = !menu.classList.contains('is-open');
      menu.classList.toggle('is-open', next);
      toggle.setAttribute('aria-expanded', next ? 'true' : 'false');
    });
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) {
        menu.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Highlight active section link while scrolling
  const navLinks = [...document.querySelectorAll('#nav_menu a[href^="#"]')];
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if (sections.length && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = '#' + entry.target.id;
          navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0.01 }
    );
    sections.forEach((sec) => obs.observe(sec));
  }
}
