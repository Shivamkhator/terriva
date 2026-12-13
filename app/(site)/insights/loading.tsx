export default function InsightsLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        {/* Header banner (matches InsightsClient mb-4 rounded-2xl bg-primary p-8) */}
        <div className="mb-4 h-[184px] md:h-[132px] rounded-2xl bg-primary/85 p-8 flex flex-col justify-between">
          <div className="h-7 w-48 rounded-lg bg-white/20" />
          <div className="h-4 w-72 rounded-lg bg-white/15" />
        </div>
        {/* TabsList (matches w-full bg-white/80) */}
        <div className="h-10 w-full rounded-2xl bg-white/80" />
        {/* Main Insights card container */}
        <div className="flex flex-col gap-6 bg-white/80 backdrop-blur-sm border border-pink-100 rounded-2xl p-4 md:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 rounded-2xl border border-pink-100 bg-pink-50/50 p-4 flex flex-col justify-between"
              >
                <div className="h-4 w-28 rounded bg-pink-200/60" />
                <div className="h-8 w-16 rounded-lg bg-primary/15" />
                <div className="h-3 w-36 rounded bg-pink-100/70" />
              </div>
            ))}
          </div>
          <div className="h-16 rounded-xl border border-pink-100 bg-pink-50/40" />
          <div className="h-60 rounded-2xl border border-pink-100 bg-pink-50/40" />
        </div>
      </div>
    </div>
  );
}
