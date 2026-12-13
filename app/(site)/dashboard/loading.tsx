export default function DashboardLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-4 p-4 md:p-8 animate-pulse">
        {/* Header banner */}
        <div className="h-[184px] md:h-[140px] rounded-2xl bg-primary/85 p-6 flex flex-col justify-between">
          <div className="h-6 w-44 rounded-lg bg-white/20" />
          <div className="h-4 w-64 rounded-lg bg-white/15" />
        </div>
        {/* Tabs bar */}
        <div className="h-11 w-full max-w-xs rounded-xl bg-pink-100/70" />
        {/* Two-column calendar + daily flow log cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-2xl bg-white/80 border border-pink-100 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-5 w-32 rounded bg-pink-100/80" />
              <div className="flex gap-2">
                <div className="h-8 w-8 rounded-lg bg-pink-100/70" />
                <div className="h-8 w-8 rounded-lg bg-pink-100/70" />
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="h-10 rounded-md bg-pink-100/50" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-6 rounded-2xl bg-white/80 border border-pink-100 p-5 space-y-4">
            <div className="h-5 w-40 rounded bg-pink-100/80" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-16 rounded-xl bg-pink-50" />
              <div className="h-16 rounded-xl bg-pink-50" />
              <div className="h-16 rounded-xl bg-pink-50" />
              <div className="h-16 rounded-xl bg-pink-50" />
            </div>
            <div className="h-11 w-full rounded-xl bg-primary/20" />
          </div>
        </div>
      </div>
    </div>
  );
}
