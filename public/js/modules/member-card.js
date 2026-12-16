import { $ } from '../utils.js';

export function updateMemberCard() {
  const c1 = $('c1');
  const c2 = $('c2');
  const c3 = $('c3');
  const mc = $('f_mc');
  const ver = $('f_ver');
  const exp = $('f_pengalaman');
  if (c1 && mc) c1.textContent = mc.value || '-';
  if (c2 && ver) c2.textContent = ver.value || '-';
  if (c3 && exp) c3.textContent = exp.value || '-';
}

export function initMemberCard() {
  updateMemberCard();
}
