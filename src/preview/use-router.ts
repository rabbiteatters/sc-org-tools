"use client";

import { useRouter as useNextRouter } from "next/navigation";

/**
 * Preview still needs client navigation for org Personal ↔ `/{ORG}/…` switches.
 * Server revalidation is a no-op against the localStorage store.
 */
export function useRouter() {
  const router = useNextRouter();
  return {
    push: (href: string) => {
      router.push(href);
    },
    replace: (href: string) => {
      router.replace(href);
    },
    refresh() {},
  };
}
