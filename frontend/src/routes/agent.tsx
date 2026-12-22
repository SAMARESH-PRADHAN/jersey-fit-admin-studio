import { useEffect, useState } from "react";
import { createFileRoute, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { AgentShell } from "@/components/agent/agent-portal";
import { KEYS } from "@/lib/storage";
import { Toaster } from "@/components/ui/sonner";

export const Route = createFileRoute("/agent")({
  head: () => ({
    meta: [{ title: "Jersifit Agent Portal" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AgentRouteLayout,
});

function AgentRouteLayout() {
  const [session, setSession] = useState<boolean | null>(() => {
    if (typeof window !== "undefined") {
      return Boolean(window.localStorage.getItem(KEYS.agentSession));
    }
    return null;
  });
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    setSession(Boolean(window.localStorage.getItem(KEYS.agentSession)));
  }, [pathname]);

  const isLogin = pathname === "/agent/login";
  if (isLogin) {
    return (
      <>
        <Toaster theme="dark" position="top-right" />
        <Outlet />
      </>
    );
  }
  if (session === false) return <Navigate to="/agent/login" />;
  if (session === null) {
    return <div className="admin-theme admin-dark min-h-screen" aria-label="Loading agent portal" />;
  }
  return (
    <>
      <Toaster theme="dark" position="top-right" />
      <AgentShell>
        <Outlet />
      </AgentShell>
    </>
  );
}