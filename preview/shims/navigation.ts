import { useMemo } from "react";
import { back, navigate, useLoc } from "./router";

export function useRouter() {
  return useMemo(
    () => ({
      push: (h: string) => navigate(h),
      replace: (h: string) => navigate(h, true),
      back,
      refresh: () => {},
      prefetch: () => {},
    }),
    [],
  );
}
export function usePathname() {
  return useLoc().path;
}
export function useSearchParams() {
  const s = useLoc().search;
  return useMemo(() => new URLSearchParams(s), [s]);
}
