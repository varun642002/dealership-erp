import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDemoLogin } from "@/lib/demo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSession();
  if (user) redirect("/dashboard");
  const { next } = await searchParams;
  const demo = getDemoLogin();
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-white to-earth-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white">D</div>
          <h1 className="text-2xl font-semibold text-stone-900">Demo Agro Tractors</h1>
          <p className="text-sm text-stone-500">Dealership management system</p>
        </div>
        <LoginForm next={next ?? ""} demo={demo} />
      </div>
    </main>
  );
}
