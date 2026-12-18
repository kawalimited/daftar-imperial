import { $ } from '../utils.js';

export function updateMemberCard() {
  const c1 = $('c1');
  const c2 = $('c2');
  const c3 = $('c3');
  const mc = $('f_mc');
  const rp = $('f_rp_name');
  const umur = $('f_umur');
  if (c1 && mc) c1.textContent = mc.value || '-';
  if (c2 && rp) c2.textContent = rp.value || '-';
  if (c3 && umur) c3.textContent = umur.value ? `${umur.value} th` : '-';
}

export function initMemberCard() {
  updateMemberCard();
}
