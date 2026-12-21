// Stands in for `next/link`, so craftUI components copied by brand:sync run
// unchanged. Internal paths use TanStack Router's Link (client-side
// navigation, preloading on intent); outside addresses, hashes, mailto: and
// tel: stay plain anchors. The rendered markup is the same <a href> Next
// renders.

import { Link as RouterLink } from "@tanstack/react-router";
import { forwardRef } from "react";

type Href = string | { pathname?: string; query?: Record<string, string>; hash?: string };

interface NextLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: Href;
  // Next-only props, accepted and ignored here.
  as?: Href;
  legacyBehavior?: boolean;
  locale?: string | false;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  passHref?: boolean;
  prefetch?: boolean | "auto" | null;
  replace?: boolean;
  scroll?: boolean;
  shallow?: boolean;
  transitionTypes?: string[];
}

const toHref = (href: Href): string => {
  if (typeof href === "string") {
    return href;
  }
  const query = href.query ? `?${new URLSearchParams(href.query)}` : "";
  const hash = href.hash ? `#${href.hash.replace(/^#/, "")}` : "";
  return `${href.pathname ?? ""}${query}${hash}`;
};

const isInternal = (href: string) =>
  href.startsWith("/") && !href.startsWith("//");

const Link = forwardRef<HTMLAnchorElement, NextLinkProps>(
  (
    {
      as: _as,
      href,
      legacyBehavior: _legacyBehavior,
      locale: _locale,
      onNavigate: _onNavigate,
      passHref: _passHref,
      prefetch,
      replace,
      scroll,
      shallow: _shallow,
      transitionTypes: _transitionTypes,
      ...props
    },
    ref
  ) => {
    const target = toHref(href);
    if (!isInternal(target)) {
      return <a ref={ref} href={target} {...props} />;
    }
    return (
      <RouterLink
        ref={ref}
        // TanStack types `to` against the route tree; craftUI passes plain
        // strings, which it resolves the same way at runtime.
        to={target as "/"}
        preload={prefetch === false ? false : "intent"}
        replace={replace}
        resetScroll={scroll}
        {...props}
      />
    );
  }
);
Link.displayName = "Link";

export default Link;
