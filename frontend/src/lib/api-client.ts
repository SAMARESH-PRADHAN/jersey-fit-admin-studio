/**
 * Typed client connector for Jersey Fit Backend API.
 * Dispatches RPC calls to backend API / server functions.
 */

// Backend API base URL
// When running in development, backend is on port 3001
export const API_BASE_URL =
  typeof window !== "undefined"
    ? ((window as any).__JF_API_URL__ ||
       (import.meta as any).env?.VITE_API_URL ||
       (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
         ? `${window.location.protocol}//${window.location.hostname}:3001`
         : ""))
        : (process.env["VITE_API_URL"] || "http://localhost:3001");

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("/api/media/")) {
    return `${API_BASE_URL}${trimmed}`;
  }
  const localMatch = /^https?:\/\/(?:localhost|127\.0\.0\.1):3001(\/api\/media\/.+)$/.exec(trimmed);
  if (localMatch && API_BASE_URL) {
    return `${API_BASE_URL}${localMatch[1]}`;
  }
  return trimmed;
}

let activeDbRequests = 0;
const dbListeners = new Set<(busy: boolean) => void>();

export function subscribeDbActivity(fn: (busy: boolean) => void) {
  dbListeners.add(fn);
  fn(activeDbRequests > 0);
  return () => {
    dbListeners.delete(fn);
  };
}

function setDbActive(delta: number) {
  activeDbRequests = Math.max(0, activeDbRequests + delta);
  const busy = activeDbRequests > 0;
  dbListeners.forEach((fn) => fn(busy));
}

export async function callBackendApi<T = any>(
  action: string,
  params?: any,
  token?: string,
): Promise<T> {
  // Determine whether this call belongs to the Agent Portal or Admin Panel
  const isAgentContext =
    action.startsWith("agent.") ||
    (typeof window !== "undefined" && window.location.pathname.startsWith("/agent"));
  const storageKey = isAgentContext ? "jf_agent_session" : "jf_admin_session";

  // If running in browser, retrieve session token if not explicitly provided
  let authToken = token;
  if (!authToken && typeof window !== "undefined") {
    try {
      const sessionStr = window.localStorage.getItem(storageKey);
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr);
        authToken = parsed.token;
      }
    } catch {
      // ignore
    }
  }

  setDbActive(1);
  try {
    const response = await fetch(`${API_BASE_URL}/api/rpc`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ action, params }),
    });

    if (!response.ok) {
      if (response.status === 401 && authToken && typeof window !== "undefined") {
        window.localStorage.removeItem(storageKey);
        if (isAgentContext && !window.location.pathname.startsWith("/agent/login")) {
          window.location.href = "/agent/login";
        } else if (!isAgentContext && !window.location.pathname.startsWith("/admin/login")) {
          window.location.href = "/admin/login";
        }
      }
      const errorBody = await response.json().catch(() => ({ message: "Unknown server error" }));
      throw new Error(errorBody.message || `Request failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  } finally {
    setDbActive(-1);
  }
}
