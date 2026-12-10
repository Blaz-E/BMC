export default function Loading() {
  return (
    <main role="status" className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 bg-void text-cream">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-sun border-t-transparent" />
      <p className="font-display text-xs font-bold uppercase tracking-widest">Memuat…</p>
    </main>
  );
}
