import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <h1 className="mt-3 text-xl font-semibold text-stone-900">Page not found</h1>
      <p className="mt-2 text-sm text-stone-500">This page does not exist yet, or the record was removed.</p>
      <div className="mt-6">
        <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
      </div>
    </main>
  );
}
