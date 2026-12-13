export default function ProfileLoading() {
  return (
    <div className="min-h-screen animate-in fade-in duration-300">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        {/* Header banner (matches p-8 + 64px Blobatar = 128px) */}
        <div className="mb-4 h-[128px] w-full rounded-2xl bg-primary/85 p-8 flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-white/20 shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-6 w-40 rounded-lg bg-white/20" />
            <div className="h-4 w-56 rounded-lg bg-white/15" />
          </div>
        </div>

        {/* Full-width TabsList */}
        <div className="h-10 w-full rounded-2xl bg-white/80" />

        {/* Full-width Account Card */}
        <div className="w-full rounded-2xl bg-white/80 border border-pink-100 p-4 md:p-6 space-y-6 mb-24">
          <div className="h-5 w-28 rounded bg-pink-100/80" />
          <div className="p-3 rounded-xl border-2 border-pink-100 bg-pink-50/40 grid grid-cols-2 gap-2">
            <div className="h-16 rounded-lg bg-white/80 border border-pink-100" />
            <div className="h-16 rounded-lg bg-white/80 border border-pink-100" />
            <div className="col-span-2 h-12 rounded-lg bg-white/80 border border-pink-100" />
          </div>
          <div className="space-y-4 pt-3 border-t border-pink-100">
            <div className="h-11 w-full rounded-xl bg-red-100/70" />
            <div className="h-11 w-full rounded-xl bg-zinc-200/80" />
          </div>
        </div>
      </div>
    </div>
  );
}
