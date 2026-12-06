export default function InsightsLoading() {
  return (
    <div className="min-h-screen">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        <div className="mb-2 h-[184px] md:h-[140px] rounded-2xl bg-primary/85" />
        <div className="h-11 w-full max-w-xs rounded-xl bg-pink-100/70" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-36 rounded-2xl bg-white/80 border border-pink-100" />
          <div className="h-36 rounded-2xl bg-white/80 border border-pink-100" />
          <div className="h-36 rounded-2xl bg-white/80 border border-pink-100" />
        </div>
        <div className="h-64 rounded-2xl bg-white/80 border border-pink-100" />
      </div>
    </div>
  );
}
