"use client";

import { useEffect, useId, useRef } from "react";

type FormErrorDialogProps = {
  title?: string;
  messages: string[];
  onClose: () => void;
};

export function FormErrorDialog({
  title = "Can't save yet",
  messages,
  onClose,
}: FormErrorDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="error-dialog-backdrop" onMouseDown={onClose}>
      <div
        className="error-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="form-error-dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h3 id={titleId}>{title}</h3>
        <ul>
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
        <button type="button" className="btn-primary" ref={closeRef} onClick={onClose}>
          Fix selection
        </button>
      </div>
    </div>
  );
}
