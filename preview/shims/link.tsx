import { forwardRef, type AnchorHTMLAttributes } from "react";
import { navigate } from "./router";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; replace?: boolean; prefetch?: boolean; scroll?: boolean };
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, replace, prefetch, scroll, onClick, ...rest }, ref) {
  void prefetch;
  void scroll;
  return (
    <a
      ref={ref}
      href={"#"}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        navigate(href, replace);
      }}
    />
  );
});
export default Link;
