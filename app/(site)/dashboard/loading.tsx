export default function DashboardLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        {/* Header banner */}
        <div className="h-[184px] md:h-[132px] w-full rounded-2xl bg-primary/85 p-8 flex flex-col justify-between">
          <div className="h-7 w-48 rounded-lg bg-white/20" />
          <div className="h-4 w-64 rounded-lg bg-white/15" />
        </div>

        {/* Full-width TabsList */}
        <div className="h-10 w-full rounded-2xl bg-white/80" />

        {/* Full-width Track Period / Monitor Flow Card */}
        <div className="w-full rounded-2xl bg-white/80 border border-pink-100 p-6 space-y-5">
          <div className="h-12 w-full rounded-xl bg-pink-50/80 border border-pink-100" />
          <div className="h-12 w-full rounded-xl bg-pink-50/80 border border-pink-100" />
          <div className="h-12 w-full rounded-lg bg-pink-50 border border-pink-100" />
          <div className="h-12 w-full rounded-xl bg-primary/20" />
        </div>

        {/* Full-width Cycle History Calendar Card */}
        <div className="w-full rounded-2xl bg-white/80 border border-pink-100 p-6 space-y-4">
          <div className="mx-auto h-5 w-36 rounded bg-pink-100/80" />
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="h-10 rounded-md bg-pink-100/50" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
