(() => {
  const key = 'lj.preview.theme.v4';
  const themes = [
    { id: 'claude', label: 'Claude 暖陶', dot: '#c96442', meta: '#faf9f5' },
    { id: 'claude-bright', label: 'Claude 亮橙', dot: '#e06b43', meta: '#fcfbf7' },
    { id: 'tangerine', label: '阳光柑橘', dot: '#f26419', meta: '#fffdfb' },
    { id: 'default', label: '原版', dot: '#087469', meta: '#fff9f0' }
  ];
  const fromUrl = new URLSearchParams(location.search).get('theme');
  const saved = localStorage.getItem(key);
  let active = themes.some(t => t.id === fromUrl) ? fromUrl : themes.some(t => t.id === saved) ? saved : 'claude';

  function apply(id) {
    active = id;
    if (id === 'default') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = id;
    localStorage.setItem(key, id);
    const meta = document.querySelector('meta[name="theme-color"]');
    const found = themes.find(t => t.id === id);
    if (meta && found) meta.content = found.meta;
    bar.querySelectorAll('button').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.id === id));
    });
  }

  const bar = document.createElement('div');
  bar.className = 'theme-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '配色方案预览');
  bar.innerHTML = themes.map(t =>
    `<button type="button" data-id="${t.id}" aria-pressed="${t.id === active}"><i style="background:${t.dot}"></i>${t.label}</button>`
  ).join('');
  bar.addEventListener('click', e => {
    const btn = e.target.closest('button[data-id]');
    if (btn) apply(btn.dataset.id);
  });

  if (active !== 'default') document.documentElement.dataset.theme = active;
  addEventListener('DOMContentLoaded', () => {
    document.body.append(bar);
    apply(active);
  });
})();
