// Footer pile (Dialed's beans on the wordmark): cells drop onto the giant "LAKṢAṆA" letters (dots drawn in CSS: the display font has no dot-below letters) when the
// footer comes into view and settle on top of them. On a mouse, cells roll away from the cursor.
// With reduced motion the pile is worked out at once and drawn still.
import Matter from 'matter-js';

export function createPile(wrap: HTMLElement, word: HTMLElement, cv: HTMLCanvasElement, sprites: string[], reduced: () => boolean) {
  const { Engine, Bodies, Composite, Body } = Matter;
  const imgs = sprites.map((u) => { const i = new Image(); i.src = u; return i; });
  const ctx = cv.getContext('2d')!;
  let engine = Engine.create(), W = 0, H = 0, dropped = false, visible = false, raf = 0;
  const cells: Matter.Body[] = [];
  let s = 5; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  // fit the wordmark to the width, then turn each letter into a solid block the cells can rest on
  const layout = () => {
    word.style.fontSize = '100px';
    const cs = getComputedStyle(wrap), inner = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    word.style.fontSize = `${(100 * inner) / word.scrollWidth * 0.99}px`;
    const dpr = Math.min(2, devicePixelRatio);
    W = wrap.clientWidth; H = wrap.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Composite.clear(engine.world, false); cells.length = 0; dropped = false;
    const box = wrap.getBoundingClientRect(), fs = parseFloat(word.style.fontSize);
    // rest the cells on each letter's real outline top (accents included), measured from the font itself
    const ws = getComputedStyle(word), mctx = document.createElement('canvas').getContext('2d')!;
    mctx.font = `${ws.fontWeight} ${fs}px ${ws.fontFamily}`;
    const lh = parseFloat(ws.lineHeight) || fs, ref = mctx.measureText('H');
    const asc = ref.fontBoundingBoxAscent ?? fs * 0.8, desc = ref.fontBoundingBoxDescent ?? fs * 0.2;
    for (const sp of Array.from(word.children) as HTMLElement[]) {
      const b = sp.getBoundingClientRect(), m = mctx.measureText(sp.textContent || '');
      const baseline = b.top - box.top + parseFloat(getComputedStyle(sp).paddingTop || '0') + (lh - (asc + desc)) / 2 + asc;
      const top = baseline - m.actualBoundingBoxAscent, bot = baseline;
      Composite.add(engine.world, Bodies.rectangle(b.left - box.left + b.width / 2, (top + bot) / 2, b.width * 0.9, Math.max(6, bot - top), { isStatic: true, friction: 0.9 }));
    }
    Composite.add(engine.world, [
      Bodies.rectangle(W / 2, H + 30, W * 2, 60, { isStatic: true }),
      Bodies.rectangle(-30, H / 2, 60, H * 3, { isStatic: true }), Bodies.rectangle(W + 30, H / 2, 60, H * 3, { isStatic: true }),
    ]);
  };

  const drop = () => {
    if (dropped) return; dropped = true;
    const n = W < 760 ? 26 : 46, rmin = W < 760 ? 15 : 24, rmax = W < 760 ? 26 : 46;
    for (let k = 0; k < n; k++) {
      const rad = rmin + r() * (rmax - rmin);
      const b = Bodies.circle(rad + r() * (W - 2 * rad), -rad - r() * H * (reduced() ? 1.2 : 2.4), rad, { restitution: 0.25, friction: 0.6, frictionAir: 0.012, density: 0.002 });
      (b as any).sprite = k % imgs.length; (b as any).rad = rad; Body.setAngle(b, r() * 6);
      cells.push(b); Composite.add(engine.world, b);
    }
    if (reduced()) { for (let i = 0; i < 900; i++) Engine.update(engine, 1000 / 60); draw(); }
  };

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    for (const b of cells) {
      const rad = (b as any).rad, size = (rad * 2) / 0.84, img = imgs[(b as any).sprite];
      ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
      ctx.shadowColor = 'rgba(60,20,35,.28)'; ctx.shadowBlur = rad * 0.5; ctx.shadowOffsetY = rad * 0.2;
      if (img.complete) ctx.drawImage(img, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  };

  // cells roll away from a mouse cursor (no effect on touch, so scrolling stays free)
  let mx = -1e4, my = -1e4;
  wrap.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const b = wrap.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; });
  wrap.addEventListener('pointerleave', () => { mx = my = -1e4; });

  const tick = () => {
    for (const b of cells) {
      const dx = b.position.x - mx, dy = b.position.y - my, d = Math.hypot(dx, dy), R = 120;
      if (d < R && d > 1) Body.applyForce(b, b.position, { x: (dx / d) * 0.0009 * b.mass * (1 - d / R) * 60, y: (dy / d) * 0.0009 * b.mass * (1 - d / R) * 60 - 0.0004 * b.mass * 60 });
    }
    Engine.update(engine, 1000 / 60); draw();
    raf = visible && !reduced() ? requestAnimationFrame(tick) : 0;
  };

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) { drop(); if (!raf && !reduced()) raf = requestAnimationFrame(tick); }
  }, { threshold: 0.25 }).observe(wrap);

  let rt = 0; const relayout = () => { engine = Engine.create(); layout(); if (visible) drop(); else draw(); };
  addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(relayout, 200); });
  document.fonts.ready.then(relayout);
  layout();
}
