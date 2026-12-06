export default function SiteLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <video
        src="/Loader.webm"
        className="mx-auto w-16 h-16"
        autoPlay
        loop
        muted
        playsInline
      />
    </div>
  );
}
