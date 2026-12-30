import StudioGalleryClient from "./studio-gallery-client";

export default async function StudioClientGalleryPage({
  params,
}: {
  params: Promise<{ accessCode: string }>;
}) {
  const { accessCode } = await params;
  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-12 text-white">
      <p className="text-xs uppercase tracking-[0.2em] text-white/50">
        BRIGHTLINE Photography
      </p>
      <h1 className="mt-3 font-serif text-3xl tracking-tight">Client gallery</h1>
      <p className="mt-2 max-w-xl text-sm text-white/60">
        Review proofs, mark selections, and submit feedback for your project.
      </p>
      <div className="mt-10">
        <StudioGalleryClient accessCode={accessCode} />
      </div>
    </div>
  );
}
