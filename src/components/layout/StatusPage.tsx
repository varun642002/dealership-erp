import { ButtonLink } from "@/components/ui";

/** Shared body for 404 / 403 pages: big soft code, headline, text and a way back. */
export function StatusPage({
  code,
  title,
  text,
  icon,
}: {
  code: string;
  title: string;
  text: string;
  icon: React.ReactNode;
}) {
  return (
    <main id="main-content" className="relative isolate flex min-h-[70vh] items-center justify-center overflow-hidden px-4 py-16">
      <p aria-hidden className="absolute -z-10 select-none text-[clamp(10rem,32vw,22rem)] font-semibold leading-none tracking-[-0.06em] text-brand-100/70">
        {code}
      </p>
      <div className="mx-auto max-w-md animate-fade-up text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-surface text-brand-700 shadow-md ring-1 ring-line [&_svg]:size-6">{icon}</span>
        <h1 className="mt-5 text-title text-ink">{title}</h1>
        <p className="mt-2 text-body text-muted">{text}</p>
        <div className="mt-7 flex justify-center gap-2">
          <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
        </div>
        <p className="mt-6 text-label text-faint">Error {code}</p>
      </div>
    </main>
  );
}
