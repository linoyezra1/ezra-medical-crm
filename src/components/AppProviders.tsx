import { headers } from "next/headers";
import { AppProvider } from "@/lib/store";
import { CrmUserProvider } from "@/lib/crm-user-context";
import { emptyAppData, loadAppData } from "@/lib/load-app-data";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

function shouldSkipCrmBootstrap(pathname: string) {
  return (
    pathname.startsWith("/p/") ||
    pathname === "/exam" ||
    pathname.startsWith("/exam/")
  );
}

export async function AppProviders({ children }: { children: React.ReactNode }) {
  // Skip DB during Next.js production build (Railway private host is unreachable there)
  const isBuild = process.env.NEXT_PHASE === "phase-production-build";
  const pathname = (await headers()).get("x-pathname") ?? "";
  const initial =
    isBuild || shouldSkipCrmBootstrap(pathname)
      ? emptyAppData()
      : await loadAppData();

  return (
    <CrmUserProvider>
      <AppProvider initial={initial}>
        <AppShell>{children}</AppShell>
      </AppProvider>
    </CrmUserProvider>
  );
}
