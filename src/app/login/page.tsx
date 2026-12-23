import { redirect } from "next/navigation";
import { BrandMark } from "@/components/layout/BrandMark";
import { getSession } from "@/lib/auth";
import { getDemoLogin } from "@/lib/demo";
import { BrandPanel } from "./BrandPanel";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

const DEALER = "Demo Agro Tractors";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSession();
  if (user) redirect("/dashboard");
  const { next } = await searchParams;
  const demo = getDemoLogin();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <BrandPanel dealerName={DEALER} />
      <main id="main-content" tabIndex={-1} className="flex items-center justify-center bg-surface px-5 py-10 outline-none sm:px-10">
        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="size-10" />
            <div>
              <p className="text-[15px] font-semibold leading-tight tracking-tight text-ink">{DEALER}</p>
              <p className="text-label text-muted">Dealership ERP</p>
            </div>
          </div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">Sign in</h1>
          <p className="mb-7 mt-1.5 text-body text-muted">Use your work email to open the dealership workspace.</p>
          <LoginForm next={next ?? ""} demo={demo} />
        </div>
      </main>
    </div>
  );
}
