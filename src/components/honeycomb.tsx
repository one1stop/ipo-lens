const R = 5, W = R * Math.sqrt(3), GAP = 0.88;
const n = (v: number) => String(Math.round(v * 100) / 100);

/**
 * The 100 cells nearest a point midway between two neighbours. That point makes exactly 100 fit
 * in an even circle. Ordered from the bottom row up and from the middle of each row outwards,
 * so the comb fills like honey in a round pot.
 */
export const CELLS = Array.from({ length: 21 * 21 }, (_, i) => {
  const row = Math.floor(i / 21) - 10, col = (i % 21) - 10;
  return { x: (col + (row % 2 ? 0.5 : 0) - 0.5) * W, y: row * R * 1.5 };
})
  .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
  .slice(0, 100)
  .sort((a, b) => b.y - a.y || Math.abs(a.x) - Math.abs(b.x) || a.x - b.x);

// The drawing starts at 0,0 because <use> always places a symbol there.
const EDGE = Math.max(...CELLS.map((c) => Math.max(Math.abs(c.x) + W / 2, Math.abs(c.y) + R)));
const VIEW = `0 0 ${n(2 * EDGE)} ${n(2 * EDGE)}`;

function outline({ x, y }: { x: number; y: number }): string {
  const w = (W / 2) * GAP, h = R * GAP;
  return `M${n(EDGE + x)} ${n(EDGE + y - h)}l${n(w)} ${n(h / 2)}v${n(h)}l${n(-w)} ${n(h / 2)}l${n(-w)} ${n(-h / 2)}v${n(-h)}z`;
}
const cells = (count: number) => CELLS.slice(0, count).map(outline).join("");

/** Cells to fill for a percentage: one each, and at least one because no chance here is zero. */
export const filled = (percent: number) => Math.min(100, Math.max(1, Math.round(percent)));

/** The empty comb, drawn once per page and reused by every chart. */
export const HoneycombShape = () => <svg className="absolute size-0" aria-hidden><symbol id="comb" viewBox={VIEW}><path d={cells(100)} /></symbol></svg>;

/** 100 cells, one for each percent. Null draws an empty comb. The figure must also be written next to it. */
export function Honeycomb({ percent, className }: { percent: number | null; className: string }) {
  const count = percent === null ? 0 : filled(percent);
  return (
    <svg viewBox={VIEW} className={className} aria-hidden data-testid="comb" data-filled={count}>
      <use href="#comb" className="fill-line" />
      {count > 0 && <path d={cells(count)} fill="currentColor" />}
    </svg>
  );
}
