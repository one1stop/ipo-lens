import { istDateTime } from "@/lib/format";
import type { Reading } from "@/lib/types";

/** Step chart: a value holds until the next reading. Gaps mean there was no quote. */
export function Trend({ readings, format, label }: { readings: Reading[]; format: (v: number) => string; label: string }) {
  const known = readings.filter((r) => r.value !== null);
  const first = readings[0], last = readings.at(-1);
  if (!first || !last || known.length < 2) {
    return <p className="text-sm text-muted">The {label} trend appears after at least two different readings are saved.</p>;
  }
  const values = known.map((r) => r.value!);
  const lo = Math.min(...values), hi = Math.max(...values);
  const t0 = first.at.getTime(), span = last.at.getTime() - t0 || 1;
  const x = (r: Reading) => ((r.at.getTime() - t0) / span) * 300;
  const y = (v: number) => (hi === lo ? 50 : 92 - ((v - lo) / (hi - lo)) * 84);
  let path = "", drawing = false;
  for (const r of readings) {
    if (r.value === null) {
      if (drawing) path += `H${x(r)}`;
      drawing = false;
    } else {
      path += drawing ? `H${x(r)}V${y(r.value)}` : `M${x(r)} ${y(r.value)}`;
      drawing = true;
    }
  }
  return (
    <figure>
      <div className="flex gap-3">
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="h-32 min-w-0 flex-1 border-b border-line" role="img"
          aria-label={`${label} from ${format(values[0]!)} to ${format(values.at(-1)!)}; lowest ${format(lo)}, highest ${format(hi)}`}>
          <path d={path} fill="none" stroke="var(--brand)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="flex flex-col justify-between text-sm text-muted" aria-hidden><span>{format(hi)}</span>{hi !== lo && <span>{format(lo)}</span>}</div>
      </div>
      <figcaption className="mt-1 flex justify-between gap-2 text-sm text-muted"><span>{istDateTime(first.at)}</span><span className="text-right">{istDateTime(last.at)}</span></figcaption>
    </figure>
  );
}
