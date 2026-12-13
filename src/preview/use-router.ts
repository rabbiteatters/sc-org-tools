const router = {
  refresh() {},
};

/** Preview data lives in a client store, so there is nothing to re-fetch. */
export function useRouter() {
  return router;
}
