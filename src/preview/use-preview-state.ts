"use client";

import { useSyncExternalStore } from "react";
import {
  getPreviewState,
  getServerPreviewState,
  subscribePreviewState,
} from "./store";
import type { PreviewState } from "./types";

export function usePreviewState(): PreviewState {
  return useSyncExternalStore(
    subscribePreviewState,
    getPreviewState,
    getServerPreviewState,
  );
}
