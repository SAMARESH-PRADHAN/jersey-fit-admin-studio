import { useEffect, useState } from "react";
import { subscribeDbActivity } from "@/lib/api-client";

export function GlobalLogoLoader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return subscribeDbActivity((busy) => {
      if (timer) clearTimeout(timer);
      if (busy) {
        // 120ms debounce prevents flicker on fast queries
        timer = setTimeout(() => setVisible(true), 120);
      } else {
        setVisible(false);
      }
    });
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Syncing with database"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-background/55 backdrop-blur-xs"
    >
      <div className="relative flex size-20 items-center justify-center rounded-full bg-card/90 shadow-xl ring-1 ring-border">
        <span className="absolute inset-0 animate-spin rounded-full border-3 border-transparent border-t-admin-blue border-r-admin-lime" />
        <img
          src="/Logo.svg"
          alt="Jersey Fit loading"
          className="h-10 w-10 object-contain"
        />
      </div>
    </div>
  );
}