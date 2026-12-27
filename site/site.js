// Theme pictures: click, or arrow keys inside the row of tabs.
const tabs = [...document.querySelectorAll('[role=tab]')];
const panel = document.getElementById('theme-shot');
const img = panel.querySelector('img');
const shots = img.getAttribute('src').replace(/[^/]*$/, '');
function show(t) {
  for (const x of tabs) {
    x.setAttribute('aria-selected', String(x === t));
    x.tabIndex = x === t ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', t.id);
  img.src = `${shots}${t.id.slice(2)}.webp`;
  const name = t.textContent.trim();
  img.alt =
    document.documentElement.lang === 'fr'
      ? `BrowserOS avec le thème ${name}`
      : `BrowserOS with the ${name} theme`;
}
for (const [i, t] of tabs.entries()) {
  t.addEventListener('click', () => show(t));
  t.addEventListener('pointerenter', () => (new Image().src = `${shots}${t.id.slice(2)}.webp`), {
    once: true,
  });
  t.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    const n = tabs[(i + d + tabs.length) % tabs.length];
    n.focus();
    show(n);
  });
}
