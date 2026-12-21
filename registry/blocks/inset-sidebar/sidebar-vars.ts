import type * as React from "react";

/* ─────────────────────────────────────────────────────────
 * SIDEBAR VARIABLES: read DESIGN.md before changing anything here.
 *
 * Five numbers set the whole sidebar. Change any of them and every icon,
 * logo, avatar, label, count and button stays on its line, because every
 * class below reads these variables instead of fixed sizes.
 *
 *   P  --sb-pad      padding around the rows
 *   i  --sb-icon     icon size (the icon column's width)
 *   g  --sb-gap      icon → text gap
 *   h  --sb-row      row height
 *   r  --sb-radius   row and button corner radius
 *   W  --sb-card     the card's width (shadcn's width adds the margin)
 *
 * The sidebar is a card floating on a tinted window: a margin m = P on
 * three sides (none towards the page), corners R = r + P so they're
 * concentric with the rows inside. Every line below is measured from the
 * card's own left edge.
 *
 * The lines they produce (x from the card's left edge):
 *
 *   left spine   xₛ = P + (h − i)/2 + i/2   centre of every leading item
 *   text edge    xₑ = xₛ + i/2 + g          where every label starts
 *   right spine  W − xₛ                     centre of every trailing item
 *   header band  H  = h + 2P                the card's header; the page's
 *                                           top bar is H + 2m tall, so its
 *                                           centre (m + H/2) meets the
 *                                           header's
 *
 * Limits: i ≤ h (else the row inset goes negative), and a logo or avatar
 * no taller than h.
 * ───────────────────────────────────────────────────────── */

// Kept in reading order (the numbers to edit, then what follows from them),
// not alphabetical.
// oxlint-disable-next-line sort-keys
export const SIDEBAR_VARS = {
  // ── Edit these ──────────────────────────────────────────
  "--sb-pad": "0.5rem",
  "--sb-icon": "1rem",
  "--sb-gap": "0.5rem",
  "--sb-row": "2rem",
  "--sb-radius": "0.375rem",
  "--sb-card": "15rem",

  // ── Derived: don't edit, they follow the numbers above ──
  // pₓ: the row's side inset; puts the icon slot's centre on the spine.
  "--sb-inset": "calc((var(--sb-row) - var(--sb-icon)) / 2)",
  // H: header and footer bands, and the page's top bar.
  "--sb-band": "calc(var(--sb-row) + 2 * var(--sb-pad))",
  // o: icons draw about 1px inside their box; text-only labels move in by
  // this much so they start where the icon lines start.
  "--sb-nudge": "calc(var(--sb-icon) / 16)",
  // Space above each section, and the height of a section label.
  "--sb-section": "calc(var(--sb-row) / 2)",
  "--sb-label": "calc(var(--sb-row) - var(--sb-pad))",
  // R: the card's corners, concentric with the rows' (r) at distance P.
  "--sb-card-radius": "calc(var(--sb-radius) + var(--sb-pad))",
  // shadcn's width: the card plus its left margin m = P.
  "--sidebar-width": "calc(var(--sb-card) + var(--sb-pad))",
  // The page's top bar: H + 2m, so its centre sits on the card header's.
  "--sb-top": "calc(var(--sb-band) + 2 * var(--sb-pad))",
} as React.CSSProperties;

/* ── Classes built on the variables ───────────────────────
 * Each one is a rule; DESIGN.md says why. Use these instead of fixed
 * sizes (h-8, px-2, size-4) anywhere inside the sidebar.
 */

/** A row: h tall, side inset pₓ, gap g. Its leading SLOT lands on the
 *  left spine and its text on the text edge. Active = colour and
 *  background, never weight. */
export const ROW =
  "h-(--sb-row) gap-(--sb-gap) rounded-(--sb-radius) px-(--sb-inset) py-0 font-normal text-sidebar-foreground/70 hover:text-sidebar-accent-foreground focus-visible:ring-inset data-[active=true]:font-normal data-[active=true]:text-sidebar-accent-foreground";

/** The leading slot, exactly i × i. A bigger logo or avatar overflows it
 *  evenly on both sides, so its centre stays on the spine and the text
 *  still starts on the text edge. */
export const SLOT =
  "flex size-(--sb-icon) shrink-0 items-center justify-center";

/** An h × h button. Placed flush against the padding, its centre lands on
 *  a spine: first on the right → right spine; each extra one steps left
 *  by h. */
export const SQUARE =
  "flex size-(--sb-row) shrink-0 items-center justify-center rounded-(--sb-radius) text-sidebar-foreground/70 outline-hidden ring-sidebar-ring transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-inset";

/** A section label: h − P tall; text starts on the icon column's left
 *  edge, nudged in by o to meet the icon ink; its chevron sits in a SLOT
 *  on the right spine. */
export const LABEL =
  "h-(--sb-label) gap-(--sb-gap) rounded-(--sb-radius) pr-(--sb-inset) pl-[calc(var(--sb-inset)+var(--sb-nudge))] font-normal text-sidebar-foreground/60";

/** Header and footer bands: H = h + 2P, one row inside, centred on the
 *  same line as the page's top bar. */
export const BAND =
  "h-(--sb-band) shrink-0 flex-row items-center gap-0 p-(--sb-pad)";

/** An icon inside a SLOT fills it, so the icon size is the slot size. */
export const ICON = "size-full";

/* ── The card ─────────────────────────────────────────────
 * shadcn's floating variant pads the container `p-2` and gives the card
 * `rounded-lg border shadow-sm`. These put it on the variables, with a
 * layered shadow for the edge instead of a border.
 */

/** On `<Sidebar variant="floating">`: margin m = P on three sides (left,
 *  top, bottom), none towards the page; the card (`sidebar-inner`) gets
 *  R = r + P corners, the page's surface, and a shadow for its edge.
 *  shadcn's 1px border is removed: it would push everything inside 1px
 *  off its line. Forced-colors mode (which drops shadows) gets an outline
 *  instead, which takes no space. */
export const CARD =
  "p-(--sb-pad) pr-0 [&>[data-slot=sidebar-inner]]:rounded-(--sb-card-radius)! [&>[data-slot=sidebar-inner]]:border-0! forced-colors:[&>[data-slot=sidebar-inner]]:outline [&>[data-slot=sidebar-inner]]:bg-background [&>[data-slot=sidebar-inner]]:shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.05),0_4px_12px_-4px_oklch(0_0_0/0.08)]! dark:[&>[data-slot=sidebar-inner]]:shadow-[0_0_0_1px_oklch(1_0_0/0.08)]!";

/** A field is a row: h tall, inset pₓ, gap g, icon in a SLOT on the
 *  spine, text on the text edge, a shortcut in a SLOT on the right spine.
 *  Its edge is a shadow ring, its focus a wider ring. */
export const FIELD =
  "flex h-(--sb-row) shrink-0 cursor-text items-center gap-(--sb-gap) rounded-(--sb-radius) px-(--sb-inset) text-sm shadow-[0_0_0_1px_var(--border)] focus-within:shadow-[0_0_0_2px_var(--ring)]";

/* ── Levels ───────────────────────────────────────────────
 * A row with `to` opens a deeper list in place of the main one. The two
 * cross-fade while nudging P (8px) in the direction of travel: the new
 * list comes from the side you're heading to, the old one drifts to the
 * other. Short and front-loaded, so it reads as a swap, not a slide.
 */
export const LEVEL_MOTION = {
  duration: 0.2,
  ease: [0.32, 0.72, 0, 1] as const,
  /** How far each list drifts, in px: one padding, P. */
  nudge: 8,
};
