export default function ProfileLoading() {
  return (
    <div className="min-h-screen">
      <div className="flex w-full max-w-5xl mx-auto flex-col gap-2 p-4 md:p-8 animate-pulse">
        <div className="mb-4 h-[188px] md:h-[140px] rounded-2xl bg-primary/85" />
        <div className="h-10 w-full rounded-2xl bg-white/80" />
        <div className="h-96 w-full rounded-2xl bg-white/80 border border-pink-100 mb-24" />
      </div>
    </div>
  );
}
