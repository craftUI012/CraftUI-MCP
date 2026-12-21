// Stands in for `next/font/google`, so craftUI's lib/fonts.ts is copied
// unchanged. Next downloads the Google font at build time and returns a class
// that sets a CSS variable; here the same font files come from Fontsource
// (shims/fonts.css imports them) and the class is defined there too.
//
// Each call returns `variable`: a class named after the CSS variable it sets
// ("--font-sans" → "nf--font-sans"). shims/fonts.css defines one class per
// font + variable pair lib/fonts.ts uses; a new pair there needs a line there.

interface FontOptions {
  variable?: string;
  subsets?: string[];
  weight?: string | string[];
  style?: string | string[];
  display?: string;
}

interface FontResult {
  className: string;
  variable: string;
  style: { fontFamily: string };
}

const font =
  (family: string) =>
  (options: FontOptions = {}): FontResult => ({
    className: `nf-${family.replaceAll(" ", "-").toLowerCase()}`,
    style: { fontFamily: family },
    variable: options.variable ? `nf${options.variable}` : "",
  });

export const Geist = font("Geist Variable");
export const Geist_Mono = font("Geist Mono Variable");
export const Inter = font("Inter Variable");
export const Caveat = font("Caveat");
