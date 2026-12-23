import { ShieldCheck } from "lucide-react";
import { Alert, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ChangeForm } from "./ChangeForm";

export const metadata = { title: "Change password" };

export default async function Page() {
  const user = await requireUser({ allowMustChange: true });
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader
        icon={<ShieldCheck />}
        title="Change password"
        description={user.mustChangePw ? "You must set a new password before continuing." : "Choose a new password for your account."}
      />
      {user.mustChangePw && (
        <Alert tone="warning" title="Password change required" className="mb-5">
          The other pages unlock as soon as you save a new password.
        </Alert>
      )}
      <ChangeForm />
    </div>
  );
}
