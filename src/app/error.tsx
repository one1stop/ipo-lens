"use client";

export default function ErrorPage() {
  return (
    <div role="alert" className="space-y-3 py-10 text-center">
      <h1 className="pt-6 text-2xl font-bold">We couldn&apos;t load this page</h1>
      <p>The database may be unreachable. Try again in a minute.</p>
      <button onClick={() => window.location.reload()} className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-on-brand">Try again</button>
    </div>
  );
}
