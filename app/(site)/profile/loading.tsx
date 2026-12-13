export default function ProfileLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-4 p-4 md:p-8 animate-pulse">
        {/* Header banner */}
        <div className="h-[188px] md:h-[140px] rounded-2xl bg-primary/85 p-6 flex flex-col justify-between">
          <div className="h-6 w-40 rounded-lg bg-white/20" />
          <div className="h-4 w-60 rounded-lg bg-white/15" />
        </div>
        {/* Tabs bar */}
        <div className="h-10 w-full max-w-xs rounded-2xl bg-white/80 border border-pink-100" />
        {/* Profile details card */}
        <div className="rounded-2xl bg-white/80 border border-pink-100 p-6 space-y-4 mb-24">
          <div className="grid grid-cols-2 gap-3">
            <div className="h-16 rounded-lg bg-pink-50" />
            <div className="h-16 rounded-lg bg-pink-50" />
            <div className="col-span-2 h-12 rounded-lg bg-pink-50" />
          </div>
          <div className="h-11 w-full rounded-xl bg-red-100/70" />
          <div className="h-11 w-full rounded-xl bg-zinc-200/80" />
        </div>
      </div>
    </div>
  );
}
