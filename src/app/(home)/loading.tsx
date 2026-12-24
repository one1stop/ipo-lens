export default function Loading() {
  return (
    <div role="status" aria-label="Loading">
      <div className="bleed mb-5 h-64" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[30rem] animate-pulse rounded-2xl bg-card" />)}</div>
    </div>
  );
}
