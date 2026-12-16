export function initFaq() {
  const faq = document.getElementById('faq');
  if (!faq) return;
  faq.querySelectorAll('details').forEach((item) => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      faq.querySelectorAll('details[open]').forEach((other) => {
        if (other !== item) other.open = false;
      });
    });
  });
}
