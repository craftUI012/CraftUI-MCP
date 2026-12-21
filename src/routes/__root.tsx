import { SoundProvider } from "@web-kits/audio/react";
import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";

import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { META_THEME_COLORS } from "@/constants/site";
import { fontVariables } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { baseHead, mergeHeads } from "@/seo/head";
import { siteJsonLd } from "@/seo/json-ld";

import appCss from "../app.css?url";

// The same document craftUI's app/layout.tsx renders: theme-color script,
// body classes, sound, theme and toaster. Site-wide tags and JSON-LD come
// from seo/ here; each page adds its own with createPageHead.
const THEME_COLOR_SCRIPT = `
              try {
                if (localStorage.theme === 'dark' || ((!('theme' in localStorage) || localStorage.theme === 'system') && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                  document.querySelector('meta[name="theme-color"]').setAttribute('content', '${META_THEME_COLORS.dark}')
                }
              } catch (_) {}
            `;

const RootDocument = ({ children }: { children: React.ReactNode }) => (
  <html data-scroll-behavior="smooth" lang="en" suppressHydrationWarning>
    <head>
      <HeadContent />
      <script dangerouslySetInnerHTML={{ __html: THEME_COLOR_SCRIPT }} />
      <meta name="theme-color" content={META_THEME_COLORS.light} />
    </head>
    <body
      className={cn(
        "text-foreground group/body overscroll-none font-sans antialiased [--footer-height:--spacing(14)] [--header-height:--spacing(14)] xl:[--footer-height:--spacing(24)]",
        fontVariables
      )}
    >
      <SoundProvider>
        <ThemeProvider>
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
      </SoundProvider>
      <Scripts />
    </body>
  </html>
);

export const Route = createRootRoute({
  head: () =>
    mergeHeads(baseHead(), siteJsonLd(), {
      links: [{ href: appCss, rel: "stylesheet" }],
    }),
  shellComponent: RootDocument,
});
