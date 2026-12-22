"use client";

import { useEffect } from "react";

/** Keep overlay popups below the beta strip as that strip wraps or resizes. */
export function AppChromeOffset() {
  useEffect(() => {
    const root = document.documentElement;
    const banner = document.querySelector<HTMLElement>(".beta-banner");

    function apply() {
      const height = banner ? banner.getBoundingClientRect().height : 0;
      root.style.setProperty("--app-chrome-top", `${height}px`);
    }

    apply();
    if (!banner) {
      root.style.setProperty("--app-chrome-top", "0px");
      return;
    }

    const observer = new ResizeObserver(apply);
    observer.observe(banner);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);

  return null;
}
