export default function InsightsLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 mb-24 animate-pulse">
        {/* Header banner */}
        <div className="mb-2 h-[184px] md:h-[128px] w-full rounded-2xl bg-primary/85 p-8 flex flex-col justify-between">
          <div className="h-7 w-48 rounded-lg bg-white/20" />
          <div className="h-4 w-72 rounded-lg bg-white/15" />
        </div>

        {/* Full-width TabsList */}
        <div className="h-10 w-full rounded-2xl bg-white/80" />

        {/* Exact 12-col Insights Grid: col-span-5 Overview + col-span-7 Flow Intensity + col-span-12 Period Length */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Overview Card */}
          <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-5 flex flex-col gap-4">
            <div className="h-5 w-24 rounded bg-pink-100/80" />
            <div className="mx-auto h-40 w-40 rounded-full bg-pink-100/60" />
            <div className="h-16 rounded-xl bg-pink-50 border border-pink-100" />
            <div className="grid grid-cols-2 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-pink-50/70 border border-pink-100"
                />
              ))}
            </div>
            <div className="h-14 rounded-xl bg-pink-50/70 border border-pink-100" />
          </div>

          {/* Flow Intensity Chart Card */}
          <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-7 flex flex-col gap-4">
            <div className="h-5 w-32 rounded bg-pink-100/80" />
            <div className="flex-1 min-h-[300px] rounded-xl bg-pink-50/50 border border-pink-100" />
          </div>

          {/* Period Length Chart Card */}
          <div className="bg-white/80 border border-pink-100 rounded-2xl p-4 md:p-6 lg:col-span-12 flex flex-col gap-4">
            <div className="h-5 w-32 rounded bg-pink-100/80" />
            <div className="h-56 rounded-xl bg-pink-50/50 border border-pink-100" />
          </div>
        </div>
      </div>
    </div>
  );
}
