"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Client redirect for static preview export (next.config redirects are skipped there). */
export function LegacyRedirect({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return (
    <div className="app-shell" data-testid="legacy-redirect">
      <p className="empty-state">
        Moved to <a href={to}>{to}</a>…
      </p>
    </div>
  );
}
