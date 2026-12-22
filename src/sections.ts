// The sections after the cancer types: how the genes are picked, the numbers, how far to trust them,
// and a lookup for doctors. Everything shown traces to the notebooks; see data.ts for sources.
import { TYPES, type CancerType } from './data';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;

/* ---------- genetic algorithm: 17,947 gene lines; across five generations about half go dark ---------- */
export function createGA(stage: HTMLElement, cv: HTMLCanvasElement, reduced: () => boolean) {
  const TOTAL = 17947, KEPT = 8971, ctx = cv.getContext('2d')!;
  // which genes survive is drawn at random here: the COUNT is real (multiclass GA), the pattern is illustrative
  let s = 9; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Float32Array(TOTAL), drop = new Float32Array(TOTAL);
  const idx = Array.from({ length: TOTAL }, (_, i) => i).sort(() => r() - 0.5);
  for (let i = 0; i < TOTAL; i++) { h[i] = 0.25 + Math.pow(r(), 2.2) * 0.75; }
  idx.forEach((g, k) => { drop[g] = k < TOTAL - KEPT ? (k / (TOTAL - KEPT)) : 2; });     // order in which genes are dropped
  const genEl = stage.querySelector<HTMLElement>('.gen')!, countEl = stage.querySelector<HTMLElement>('.count')!;
  const draw = (p: number) => {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio);
    if (cv.width !== Math.round(W * dpr)) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const gone = clamp((p - 0.12) / 0.7), per = W / TOTAL;
    for (const dim of [true, false]) {                                    // dim lines first, kept lines on top
      ctx.fillStyle = dim ? 'rgba(42,18,32,.07)' : 'rgba(90,24,52,.34)';
      ctx.beginPath();
      for (let i = 0; i < TOTAL; i++) {
        const out = drop[i] < gone; if (out !== dim) continue;
        const bh = h[i] * H; ctx.rect(Math.floor(i * per * 2) / 2, H - bh, 0.5, bh);
      }
      ctx.fill();
    }
    const g = Math.min(5, Math.floor(gone * 5) + (gone > 0 ? 1 : 0));
    genEl.textContent = gone <= 0 ? 'Before the search' : gone >= 1 ? 'After 5 generations' : `Generation ${g} of 5`;
    countEl.textContent = gone >= 1 ? '8,971 genes kept' : '17,947 genes';
  };
  let p = 0;
  const onScroll = () => {
    const b = stage.parentElement!.getBoundingClientRect();
    p = reduced() ? (b.top < innerHeight * 0.3 ? 1 : 0) : clamp(-b.top / Math.max(1, b.height - innerHeight));
    draw(p);
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
}

/* ---------- per-type recall as a dot plot: one row per type, sorted, weak ones labelled ---------- */
export function buildChart(host: HTMLElement, table: HTMLElement, reduced: () => boolean) {
  const rows = [...TYPES].sort((a, b) => b.r - a.r || b.n - a.n);
  host.innerHTML = `<div class="axis" aria-hidden="true">${[0, 25, 50, 75, 100].map((v) => `<span style="left:${v}%">${v}%</span>`).join('')}</div>` +
    rows.map((t) => `<div class="row${t.r < 0.85 ? ' weak' : ''}" tabindex="0" data-code="${t.code}" aria-label="${t.full}: found ${pct(t.r)}, right ${pct(t.p)} when it says so, ${t.n} samples">
      <span class="code">${t.code}</span><span class="track"><i style="--x:${t.r * 100}%"></i>${t.r < 0.85 ? `<b style="--x:${t.r * 100}%">${pct(t.r)}</b>` : ''}</span></div>`).join('');
  const tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'status'); host.appendChild(tip);
  const show = (row: HTMLElement | null) => {
    if (!row) { tip.classList.remove('on'); return; }
    const t = TYPES.find((x) => x.code === row.dataset.code)!, b = row.getBoundingClientRect(), hb = host.getBoundingClientRect();
    tip.innerHTML = `<b>${t.title}</b><span>Found ${pct(t.r)} · right ${pct(t.p)} · ${t.n} samples</span>`;
    tip.style.transform = `translate(${Math.min(hb.width - 230, (b.width * 0.12) + (b.width * 0.88) * t.r * 0.9)}px, ${b.top - hb.top - 52}px)`;
    tip.classList.add('on');
  };
  host.addEventListener('pointerover', (e) => show((e.target as HTMLElement).closest('.row')));
  host.addEventListener('pointerleave', () => show(null));
  host.addEventListener('focusin', (e) => show((e.target as HTMLElement).closest('.row')));
  host.addEventListener('focusout', () => show(null));
  table.innerHTML = `<table><thead><tr><th>Type</th><th>Full name</th><th>Found</th><th>Right when it says so</th><th>Samples</th></tr></thead><tbody>${rows.map((t) => `<tr><td>${t.code}</td><td>${t.full}</td><td>${pct(t.r)}</td><td>${pct(t.p)}</td><td>${t.n}</td></tr>`).join('')}</tbody></table>`;
  // dots slide from 0 to their value once, when the chart comes into view
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { host.classList.add('in'); o.disconnect(); } }, { threshold: 0.2 }).observe(host);
  if (reduced()) host.classList.add('in');
}

/* ---------- doctors: what it is / isn't (pill glide) and a type lookup (search expand) ---------- */
export function buildDoctors(root: HTMLElement) {
  // pill glide: a clipped copy of the labels slides under the tapped option
  const pills = root.querySelector<HTMLElement>('.pills')!, over = pills.querySelector<HTMLElement>('.over')!;
  const btns = [...pills.querySelectorAll<HTMLButtonElement>('button')], panes = [...root.querySelectorAll<HTMLElement>('.pane')];
  const pick = (i: number) => {
    btns.forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
    panes.forEach((p, j) => (p.hidden = i !== j));
    over.style.clipPath = i === 0 ? 'inset(0 50% 0 0 round 999px)' : 'inset(0 0 0 50% round 999px)';
  };
  btns.forEach((b, i) => b.addEventListener('click', () => pick(i))); pick(0);

  // search expand: the icon button grows into a field; results list the matching types
  const box = root.querySelector<HTMLElement>('.search')!, field = box.querySelector<HTMLInputElement>('input')!, toggle = box.querySelector<HTMLButtonElement>('.sbtn')!;
  const list = root.querySelector<HTMLElement>('.results')!, card = root.querySelector<HTMLElement>('.lookup')!;
  const open = (v: boolean) => { box.classList.toggle('open', v); toggle.setAttribute('aria-expanded', String(v)); if (v) field.focus(); };
  toggle.addEventListener('click', () => open(!box.classList.contains('open')));
  field.addEventListener('keydown', (e) => { if (e.key === 'Escape') { field.value = ''; render(''); open(false); toggle.focus(); } });
  const showType = (t: CancerType) => {
    card.innerHTML = `<h3>${t.full} <span>${t.code}</span></h3>
      <dl><div><dt>Where it grows</dt><dd>${t.where}</dd></div><div><dt>Found by the model</dt><dd>${pct(t.r)}</dd></div>
      <div><dt>Right when it says so</dt><dd>${pct(t.p)}</dd></div><div><dt>Samples in the check</dt><dd>${t.n}</dd></div></dl>
      <p class="gl">Genes the model's answer is most sensitive to</p>
      <ul class="genes">${t.genes.map((g) => `<li>${g}</li>`).join('')}</ul>
      <p class="warn">A list to test in the lab, not proven biomarkers. Some are not the usual genes for this tissue.</p>`;
  };
  const render = (q: string) => {
    const k = q.trim().toLowerCase();
    const hits = TYPES.filter((t) => !k || t.code.toLowerCase().includes(k) || t.full.toLowerCase().includes(k) || t.where.toLowerCase().includes(k));
    list.innerHTML = hits.length ? hits.map((t) => `<button data-code="${t.code}"><b>${t.code}</b>${t.full}</button>`).join('') : `<p class="none">No type matches "${q}". Try a code like BRCA or an organ like lung.</p>`;
  };
  field.addEventListener('input', () => render(field.value));
  list.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!b) return; showType(TYPES.find((t) => t.code === b.dataset.code)!); list.querySelectorAll('button').forEach((x) => x.setAttribute('aria-current', String(x === b))); });
  render(''); showType(TYPES.find((t) => t.code === 'BRCA')!);
}

/* ---------- Koèsia-style band reveal: each section opens from a slightly inset, rounded band ---------- */
export function bands(reduced: () => boolean) {
  const top = document.querySelector<HTMLElement>('.top')!;
  const els = [...document.querySelectorAll<HTMLElement>('.band')];
  const heads = [...document.querySelectorAll<HTMLElement>('.roll')];
  const tick = () => {
    if (!reduced()) for (const el of els) {
      const q = clamp(1 - el.getBoundingClientRect().top / innerHeight);
      const k = 1 - q * q * (3 - 2 * q);
      el.style.clipPath = k > 0.001 ? `inset(0 ${k * 5}% 0 ${k * 5}% round ${k * 28}px ${k * 28}px 0 0)` : '';
    }
    // header ink: dark text over the light sections
    const stack = document.elementsFromPoint(innerWidth / 2, 34) as HTMLElement[];
    const under = stack.find((e) => e.dataset?.ink);
    document.body.classList.toggle('ink-dark', under?.dataset.ink === 'dark');
    // the header takes the colour of the section under it, so text never runs under the logo and links
    const sec = stack.find((e) => e.matches?.('main > section, footer'));
    let bg = sec ? (sec.dataset.hb || getComputedStyle(sec).backgroundColor) : '';
    if (!sec || scrollY < 40 || sec.classList.contains('hero') || sec.classList.contains('inside')) bg = 'transparent';
    top.style.background = bg;
  };
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', tick); tick();
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.4 });
  heads.forEach((h) => { h.innerHTML = h.innerHTML.split('<br>').map((l) => `<span class="ln"><span>${l}</span></span>`).join(''); io.observe(h); });
}
