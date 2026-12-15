import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  return (
    <div className="app-shell">
      <Sidebar userName={session.user.name ?? session.user.email ?? "Coach"} role={session.user.role} />
      <main className="app-main">{children}</main>
    </div>
  );
}
