import './style.css';
import { createCell } from './cell';
import { createPile } from './pile';
import { createInside } from './inside';
import { createGA, buildChart, buildDoctors, bands } from './sections';
import { TYPES as ALL, ORG } from './data';

// every type gets its organ group's cell and ground colour
const TYPES = ALL.map((t) => ({ ...t, ...ORG[t.org] }));

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T;
const reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => reduceQ.matches;

const cell = createCell($('canvas.cell'), reduced);

/* ---------- sequence strips drifting through the hero (Dialed's flying receipts) ---------- */
{
  let s = 3; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const seq = (n: number) => Array.from({ length: n }, () => 'ACGU'[Math.floor(r() * 4)]).join('');
  const strips: { el: HTMLElement; x: number; y: number; z: number; rot: number; v: number }[] = [];
  for (let k = 0; k < 16; k++) {
    const back = k % 2 === 0, el = document.createElement('div');
    el.className = 'strip';
    const a = seq(10 + Math.floor(r() * 8)), b = seq(4), c = seq(8 + Math.floor(r() * 10));
    el.innerHTML = `${a}<b>${b}</b>${c}`;
    const z = back ? 0.45 + r() * 0.35 : 1 + r() * 0.5;
    el.style.filter = back ? `blur(${(2 + r() * 4).toFixed(1)}px)` : (r() < 0.4 ? 'blur(1.5px)' : 'none');
    el.style.opacity = back ? '0.55' : '0.95';
    $(back ? '.reads.back' : '.reads.front').appendChild(el);
    strips.push({ el, x: r() * 100, y: r() * 110, z, rot: (r() - 0.5) * 50, v: 0.6 + r() * 0.8 });
  }
  let t0 = performance.now();
  const tick = (now: number) => {
    const t = reduced() ? 0 : (now - t0) / 1000, sy = scrollY;
    for (const st of strips) {
      const y = ((st.y - t * st.v * 2.2 * st.z) % 120 + 120) % 120 - 10;
      st.el.style.transform = `translate3d(${st.x}vw, calc(${y}vh - ${sy * 0.35 * st.z}px), 0) rotate(${st.rot + Math.sin(t * 0.3 + st.x) * 6}deg) scale(${st.z})`;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- the cell travels from the hero into the type section ---------- */
const hero = $('.hero'), types = $('.types'), canvas = $('canvas.cell');
const place = () => {
  const narrow = innerWidth < 760, hr = hero.getBoundingClientRect(), tr = types.getBoundingClientRect();
  const t = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height)));          // 0 in hero, 1 when types reaches the top
  const A = narrow ? { x: 0.15, y: -0.55, s: 0.74 } : { x: 1.05, y: -0.3, s: 1.02 };
  const B = narrow ? { x: 0.3, y: -0.62, s: 0.5 } : { x: 1.75, y: -0.15, s: 0.92 };
  const e = t * t * (3 - 2 * t);
  cell.setPose(A.x + (B.x - A.x) * e, A.y + (B.y - A.y) * e, A.s + (B.s - A.s) * e, e * Math.PI * 1.2);
  canvas.style.opacity = tr.bottom < innerHeight * 0.55 ? '0' : '1';
  document.body.classList.toggle('in-types', tr.top < innerHeight * 0.5 && tr.bottom > innerHeight * 0.5);                 // leaves with the type section
};
addEventListener('scroll', place, { passive: true }); addEventListener('resize', place); place();

/* ---------- title roll: old letters slide up out of a mask, new ones rise in ---------- */
const line = $('.name .line');
function setTitle(text: string, animate: boolean) {
  const build = () => text.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="c">${c}</span>`).join('')}</span>`).join(' ');
  if (!animate || reduced()) { line.innerHTML = build(); return; }
  const old = [...line.querySelectorAll<HTMLElement>('.c')];
  old.forEach((c, i) => c.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-110%)' }], { duration: 260, delay: i * 12, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }));
  setTimeout(() => {
    line.innerHTML = build();
    line.querySelectorAll<HTMLElement>('.c').forEach((c, i) => c.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 420, delay: i * 16, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
  }, 240 + Math.min(old.length, 20) * 12);
}

/* ---------- variants: pick a type, the section floods to its tissue colour ---------- */
const group = $('.variants');
function select(i: number, animate = true, focus = false) {
  const t = TYPES[i];
  types.style.setProperty('--g', t.ground);
  cell.setColour(t.cell);
  setTitle(t.title, animate);
  $('#f-full').textContent = t.full; $('#f-where').textContent = t.where;
  $('#f-recall').textContent = `${Math.round(t.r * 100)}% of the time`; $('#f-prec').textContent = `${Math.round(t.p * 100)}%`;
  $('#f-n').textContent = String(t.n);
  group.querySelectorAll<HTMLButtonElement>('button').forEach((b, j) => { b.setAttribute('aria-checked', String(j === i)); b.tabIndex = j === i ? 0 : -1; if (j === i && focus) b.focus(); if (j === i && animate) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); });
}
const thumbs: Record<string, string> = {};
const thumb = (hex: string) => (thumbs[hex] ??= cell.thumb(hex));
group.innerHTML = TYPES.map((t) => `<button role="radio" aria-checked="false" aria-label="${t.full}"><img alt="" src="${thumb(t.cell)}"><span>${t.code}</span></button>`).join('');
group.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => select(i)));
group.addEventListener('keydown', (e) => {
  const cur = TYPES.findIndex((_, j) => (group.children[j] as HTMLElement).tabIndex === 0), d = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0;
  if (d) { e.preventDefault(); select((cur + d + TYPES.length) % TYPES.length, true, true); }
});
select(TYPES.findIndex((t) => t.code === 'GBM'), false);
($('#card-img') as unknown as HTMLImageElement).src = cell.thumb('#EE9FB3');
cell.setColour('#E9849F');                                                   // hero cell: eosin pink
new IntersectionObserver(([e]) => { const i = TYPES.findIndex((_, j) => (group.children[j] as HTMLElement).tabIndex === 0); cell.setColour(e.isIntersecting ? TYPES[i].cell : '#E9849F'); }, { threshold: 0.45 }).observe(types);

/* ---------- phone menu: four dots become a dash, a cream panel drops from the top ---------- */
{
  const btn = $('.dots'), panel = $('#panel'), top = $('.top');
  const set = (open: boolean) => {
    btn.setAttribute('aria-expanded', String(open)); top.classList.toggle('menu-open', open);
    if (open) { panel.hidden = false; requestAnimationFrame(() => panel.classList.add('open')); (panel.querySelector('a') as HTMLElement).focus(); }
    else { panel.classList.remove('open'); setTimeout(() => { if (btn.getAttribute('aria-expanded') === 'false') panel.hidden = true; }, 340); }
  };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  panel.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a')) set(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); } });
}

/* ---------- footer: cells of every tissue colour pile onto the wordmark ---------- */
{
  const sprites = ['#E9849F', ...Object.values(ORG).map((o) => o.cell)].map(thumb);
  ($('#badge-img') as unknown as HTMLImageElement).src = sprites[0];
  createPile($('.pile'), $('.word'), $('.pilecv'), sprites, reduced);
  const foot = $('.foot');
  new IntersectionObserver(([e]) => document.body.classList.toggle('in-foot', e.isIntersecting), { threshold: 0.05 }).observe(foot);
}

/* ---------- inside the cell: scroll drives the DNA and RNA story ---------- */
{
  const sec = $('.inside'), inside = createInside($('canvas.dna'), reduced);
  const caps = [...sec.querySelectorAll<HTMLElement>('.cap')], ticks = [...sec.querySelectorAll('.ticks li')];
  let curCap = -1;
  const onScroll = () => {
    const b = sec.getBoundingClientRect(), p = Math.min(1, Math.max(0, -b.top / Math.max(1, b.height - innerHeight)));
    inside.setProgress(p);
    let k = 0; caps.forEach((c, i) => { if (p >= parseFloat(c.dataset.at!)) k = i; });
    if (k !== curCap) { caps.forEach((c, i) => c.classList.toggle('on', i === k)); ticks.forEach((t, i) => t.classList.toggle('on', i <= k)); curCap = k; }
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  new IntersectionObserver(([e]) => inside.setVisible(e.isIntersecting)).observe(sec);
}
createGA($('.gstage'), $('canvas.barcode'), reduced);
buildChart($('.chart'), $('.tblwrap'), reduced);
buildDoctors($('.docs'));
bands(reduced);
new IntersectionObserver(([e]) => document.body.classList.toggle('in-hero', e.isIntersecting), { threshold: 0.35 }).observe($('.hero'));
