const SIZE = 10, R = 5.6, W = R * Math.sqrt(3), GAP = 0.88;
const n = (v: number) => String(Math.round(v * 100) / 100);

/** One cell of the 10 by 10 comb as a closed outline. Cells are numbered from the bottom right, so the comb fills upwards. */
function cell(i: number): string {
  const spot = SIZE * SIZE - 1 - i, row = Math.floor(spot / SIZE);
  const x = W / 2 + (spot % SIZE) * W + (row % 2) * (W / 2), y = R + row * R * 1.5;
  const w = (W / 2) * GAP, h = R * GAP;
  return `M${n(x)} ${n(y - h)}l${n(w)} ${n(h / 2)}v${n(h)}l${n(-w)} ${n(h / 2)}l${n(-w)} ${n(-h / 2)}v${n(-h)}z`;
}
const cells = (count: number) => Array.from({ length: count }, (_, i) => cell(i)).join("");
// The drawing starts at 0,0 because <use> always places a symbol there.
const VIEW = `0 0 ${n(W * (SIZE + 0.5))} ${n(R * 1.5 * (SIZE - 1) + R * 2)}`;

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
