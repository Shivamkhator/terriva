export default function ProfileLoading() {
  return (
    <div className="min-h-screen">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        <div className="mb-4 h-[188px] md:h-[140px] rounded-2xl bg-primary/85" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-24">
          <div className="lg:col-span-5 h-96 rounded-2xl bg-white/80 border border-pink-100" />
          <div className="lg:col-span-7 h-96 rounded-2xl bg-white/80 border border-pink-100" />
        </div>
      </div>
    </div>
  );
}
