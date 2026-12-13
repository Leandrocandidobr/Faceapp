// Roteador em memória, usado só na prévia (visualizador do Claude), no lugar do roteador do Next.
import { useSyncExternalStore } from "react";

type Loc = { path: string; search: string };
let loc: Loc = { path: "/login/", search: "" };
const stack: Loc[] = [];
const subs = new Set<() => void>();

function parse(href: string): Loc {
  const [p, q = ""] = href.split("?");
  let path = p || "/";
  if (!path.startsWith("/")) path = "/" + path;
  if (!path.endsWith("/")) path += "/";
  return { path, search: q };
}
function set(next: Loc, push: boolean) {
  if (push) stack.push(loc);
  loc = next;
  subs.forEach((f) => f());
  try {
    window.scrollTo(0, 0);
  } catch {}
}
export const navigate = (href: string, replace = false) => set(parse(href), !replace);
export const back = () => {
  const prev = stack.pop();
  if (prev) set(prev, false);
  else set(parse("/"), false);
};
export function useLoc() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => loc,
    () => loc,
  );
}
