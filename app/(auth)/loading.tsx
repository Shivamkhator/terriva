export default function AuthLoading() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background animate-pulse animate-in fade-in duration-300">
      <div className="flex w-full">
        {/* Left image panel skeleton */}
        <div className="hidden h-screen md:block md:w-2/5 lg:w-3/5 bg-primary/15" />

        {/* Right auth panel skeleton */}
        <div className="w-full flex items-center justify-center bg-background p-8 md:w-3/5 lg:w-2/5 sm:p-16">
          <div className="space-y-5 pb-8 w-full max-w-md">
            <div className="flex flex-col items-center gap-4">
              <div className="h-18 w-18 rounded-xl bg-white/80 border border-black/15" />
              <div className="h-7 w-28 rounded-lg bg-primary/15" />
              <div className="h-11 w-44 rounded-lg bg-cyan-700/20" />
            </div>

            <div className="space-y-3 pt-4">
              <div className="h-4 w-12 rounded bg-gray-300/60" />
              <div className="h-12 w-full rounded-xl bg-white/80 border border-black/15" />
              <div className="h-12 w-full rounded-xl bg-action/80" />
            </div>

            <div className="my-5 flex items-center gap-2 w-[90%] mx-auto">
              <span className="h-px flex-1 bg-gray-300/70" />
              <span className="h-3 w-6 rounded bg-gray-300/60" />
              <span className="h-px flex-1 bg-gray-300/70" />
            </div>

            <div className="h-11 w-full rounded-xl bg-white/80 border border-black/15" />
          </div>
        </div>
      </div>
    </div>
  );
}
