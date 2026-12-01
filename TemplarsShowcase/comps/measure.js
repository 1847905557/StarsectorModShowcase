window.addEventListener('load', () => document.fonts.ready.then(() => {
  const pr = document.querySelector('.page').getBoundingClientRect();
  const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left - pr.left), Math.round(b.top - pr.top), Math.round(b.width), Math.round(b.height)]; };
  const m = { fleet: r(document.querySelector('.fleet')), ships: r(document.querySelector('.ships')),
    rows: [...document.querySelectorAll('.ships .st')].map(r), H: Math.round(pr.height) };
  document.title = 'M:' + JSON.stringify(m);
}));
