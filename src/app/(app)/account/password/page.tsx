import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ChangeForm } from "./ChangeForm";

export const metadata = { title: "Change password" };

export default async function Page() {
  const user = await requireUser({ allowMustChange: true });
  return (
    <div className="mx-auto max-w-md">
      <PageHeader
        title="Change password"
        description={user.mustChangePw ? "You must set a new password before continuing." : "Choose a new password for your account."}
      />
      <ChangeForm />
    </div>
  );
}
