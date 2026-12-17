export function initAnimations() {
  const reduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  document.documentElement.classList.add('kh-anim');

  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn || btn.disabled) return;
    btn.classList.add('is-pressed');
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const rip = document.createElement('span');
    rip.className = 'kh-rip';
    rip.style.width = rip.style.height = `${size}px`;
    rip.style.left = `${e.clientX - rect.left - size / 2}px`;
    rip.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(rip);
    setTimeout(() => rip.remove(), 480);
  });

  const clearPress = () => {
    document.querySelectorAll('.btn.is-pressed').forEach((b) => b.classList.remove('is-pressed'));
  };
  document.addEventListener('pointerup', clearPress);
  document.addEventListener('pointercancel', clearPress);

  let observer = null;
  function getObserver() {
    if (observer) return observer;
    observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );
    return observer;
  }

  function tagReveal(el, cls, staggerIdx) {
    if (!el || el.classList.contains('is-visible')) return;
    if (
      !el.classList.contains('rv') &&
      !el.classList.contains('rv-down') &&
      !el.classList.contains('rv-scale')
    ) {
      el.classList.add(cls || 'rv');
    }
    if (typeof staggerIdx === 'number') {
      el.style.setProperty('--stagger', String(staggerIdx));
    }
    getObserver().observe(el);
  }

  function observeAll() {
    tagReveal(document.querySelector('nav .brand'), 'rv-down', 0);
    tagReveal(document.querySelector('.hero .hero-copy'), 'rv', 0);
    tagReveal(document.querySelector('.hero .srv'), 'rv-scale', 1);

    document.querySelectorAll('main section .head').forEach((el) => tagReveal(el, 'rv', 0));
    tagReveal(document.getElementById('an'), 'rv-scale', 1);
    document.querySelectorAll('.grid4 .blk').forEach((el, i) => tagReveal(el, 'rv', i));
    document.querySelectorAll('.steps .blk').forEach((el, i) => tagReveal(el, 'rv', i));
    tagReveal(document.getElementById('rq'), 'rv', 0);
    document.querySelectorAll('#ru .chap').forEach((el) => tagReveal(el, 'rv', 0));
    document.querySelectorAll('#ru .rule').forEach((el, i) => tagReveal(el, 'rv', Math.min(i, 4)));
    tagReveal(document.getElementById('f'), 'rv', 0);
    tagReveal(document.querySelector('#daftar .card'), 'rv-scale', 1);
    tagReveal(document.getElementById('status-form'), 'rv', 0);
    document.querySelectorAll('#komunitas .comm-card').forEach((el, i) => tagReveal(el, 'rv', i));
    document.querySelectorAll('#faq details').forEach((el, i) => tagReveal(el, 'rv', Math.min(i, 5)));
    tagReveal(document.querySelector('footer .ft-inner'), 'rv', 0);
  }

  const ruEl = document.getElementById('ru');
  if (ruEl && window.MutationObserver) {
    new MutationObserver(() => {
      document.querySelectorAll('#ru .chap').forEach((el) => tagReveal(el, 'rv', 0));
      document.querySelectorAll('#ru .rule').forEach((el, i) => tagReveal(el, 'rv', Math.min(i, 4)));
    }).observe(ruEl, { childList: true });
  }

  observeAll();
}
