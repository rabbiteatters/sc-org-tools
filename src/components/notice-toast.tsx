"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export const NOTICE_TOAST_MS = 5000;

export type NoticeToastKind = "ok" | "warning" | "error";

export type NoticeToastInput = {
  kind: NoticeToastKind;
  text: string;
  testId?: string;
};

type NoticeToastValue = {
  showNotice: (notice: NoticeToastInput) => void;
};

const NoticeToastContext = createContext<NoticeToastValue | null>(null);

/** App-wide short notices: bottom-center popup, auto-hide within 5 seconds. */
export function NoticeToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<(NoticeToastInput & { id: number }) | null>(
    null,
  );
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.getElementById("app-viewport"));
  }, []);

  const showNotice = useCallback((next: NoticeToastInput) => {
    const text = next.text.trim();
    if (!text) return;
    setNotice({ ...next, text, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const value = useMemo(() => ({ showNotice }), [showNotice]);

  return (
    <NoticeToastContext.Provider value={value}>
      {children}
      {notice && host
        ? createPortal(
            <div
              className={`notice-toast notice-toast-${notice.kind}`}
              role={notice.kind === "ok" ? "status" : "alert"}
              data-testid={notice.testId ?? "notice-toast"}
              data-kind={notice.kind}
            >
              {notice.text}
            </div>,
            host,
          )
        : null}
    </NoticeToastContext.Provider>
  );
}

export function useNoticeToast(): NoticeToastValue {
  const value = useContext(NoticeToastContext);
  if (!value) {
    throw new Error("useNoticeToast must be used within NoticeToastProvider");
  }
  return value;
}
