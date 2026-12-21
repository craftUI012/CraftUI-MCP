// Stands in for `next/navigation` on TanStack Router, for craftUI components
// copied by brand:sync. Only what those components use; add more when a
// copied file needs it (brand:sync names any `next/*` import without a shim).

import {
  notFound as routerNotFound,
  redirect as routerRedirect,
  useLocation,
  useRouter as useTanStackRouter,
} from "@tanstack/react-router";
import { useMemo } from "react";

export const usePathname = () => useLocation({ select: (l) => l.pathname });

export const useSearchParams = () => {
  const search = useLocation({ select: (l) => l.searchStr });
  return useMemo(() => new URLSearchParams(search), [search]);
};

export const useRouter = () => {
  const router = useTanStackRouter();
  return useMemo(
    () => ({
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      prefetch: (href: string) => router.preloadRoute({ to: href as "/" }),
      push: (href: string, options?: { scroll?: boolean }) =>
        router.navigate({ resetScroll: options?.scroll, to: href as "/" }),
      refresh: () => router.invalidate(),
      replace: (href: string, options?: { scroll?: boolean }) =>
        router.navigate({
          replace: true,
          resetScroll: options?.scroll,
          to: href as "/",
        }),
    }),
    [router]
  );
};

export const notFound = (): never => {
  throw routerNotFound();
};

export const redirect = (href: string): never => {
  throw routerRedirect({ href });
};
