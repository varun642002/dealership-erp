import { ButtonLink } from "@/components/ui";

export default function Forbidden() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-bold text-brand-600">403</p>
      <h1 className="mt-3 text-xl font-semibold text-stone-900">Access denied</h1>
      <p className="mt-2 text-sm text-stone-500">Your role does not have permission to view this page.</p>
      <div className="mt-6">
        <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
      </div>
    </main>
  );
}
