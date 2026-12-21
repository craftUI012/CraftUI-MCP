# Inset sidebar: alignment rules

These notes are for anyone, person or AI, changing this block. **Read the
whole file before changing a size, a padding or a class.** The sidebar
is a card floating on a tinted window, and every item in it, the card's
own margin and corners, and the page's top bar all come from five
numbers. Change a number in the right place and everything moves
together; hard-code a size anywhere and that one item drifts off its
line.

The block is an app sidebar on the shadcn/ui `Sidebar` with
`variant="floating"`: a workspace switcher and a hide button, a search
field that filters the links, two groups of links, the signed-in person,
and a top bar for the page beside it.

## Files

| File                     | Runs on     | What it holds                                                                                                            |
| ------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| `inset-sidebar.tsx`      | client      | The shell: provider (the tinted window), the floating card, header, content, footer, the taller top bar. Default export. |
| `nav-rows.tsx`           | client      | The search field (a row) with its "/" shortcut, and the links with the no-match line.                                    |
| `workspace-switcher.tsx` | client      | The header's switcher and its menu.                                                                                      |
| `sidebar-vars.ts`        | server-safe | **The numbers** (`SIDEBAR_VARS`), the classes built on them, the card (`CARD`) and the field (`FIELD`).                  |
| `nav-data.ts`            | server-safe | Types (`NavGroup`, `NavItem`, `Workspace`, `SidebarUser`), the demo content and `filterGroups`.                          |

The shadcn files in `components/ui/` (`sidebar`, `dropdown-menu`,
`avatar`) are never edited. Every change to how they look is a
`className` at the call site in this folder.

## The five numbers

They live at the top of `SIDEBAR_VARS` in `sidebar-vars.ts`, in rem. They
are the **only** sizes to edit.

| Symbol | Variable      | Default          | What it is                                         |
| ------ | ------------- | ---------------- | -------------------------------------------------- |
| P      | `--sb-pad`    | `0.5rem` (8px)   | padding around the rows, **and the card's margin** |
| i      | `--sb-icon`   | `1rem` (16px)    | icon size = icon column width                      |
| g      | `--sb-gap`    | `0.5rem` (8px)   | gap from icon to text                              |
| h      | `--sb-row`    | `2rem` (32px)    | row height                                         |
| r      | `--sb-radius` | `0.375rem` (6px) | row and button radius                              |
| W      | `--sb-card`   | `15rem` (240px)  | the **card's** width                               |

Derived, in the same object (don't edit). **Don't set
`--sidebar-width`**: here it's the card plus its margin.

| Symbol | Variable           | Formula     | Default |
| ------ | ------------------ | ----------- | ------- |
| pₓ     | `--sb-inset`       | (h − i) / 2 | 8px     |
| H      | `--sb-band`        | h + 2P      | 48px    |
| R      | `--sb-card-radius` | r + P       | 14px    |
| —      | `--sidebar-width`  | W + P       | 248px   |
| —      | `--sb-top`         | H + 2P      | 64px    |
| o      | `--sb-nudge`       | i / 16      | 1px     |
| s      | `--sb-section`     | h / 2       | 16px    |
| —      | `--sb-label`       | h − P       | 24px    |

### Sizing one sidebar without editing the file

The `style` prop takes the same variables and goes **after** the defaults
on the same elements, so the derived values are worked out from yours:

```tsx
<InsetSidebar
  style={
    {
      "--sb-icon": "1.25rem",
      "--sb-row": "2.5rem",
      "--sb-card": "16rem",
    } as React.CSSProperties
  }
/>
```

Measured in the docs preview (x from the card's left edge, y from the
window's top):

| Size    | P   | i   | g   | h   | r   | W   | Margin | R    | Icons | Text | Right | Header / top bar centre |
| ------- | --- | --- | --- | --- | --- | --- | ------ | ---- | ----- | ---- | ----- | ----------------------- |
| Compact | 6   | 14  | 6   | 28  | 5   | 224 | 6      | 11px | 20    | 33   | 204   | 26 / 26                 |
| Default | 8   | 16  | 8   | 32  | 6   | 240 | 8      | 14px | 24    | 40   | 216   | 32 / 32                 |
| Large   | 12  | 20  | 10  | 40  | 8   | 272 | 12     | 20px | 32    | 52   | 240   | 44 / 44                 |

## The card

- **Margin m = P on three sides** (left, top, bottom), none towards the
  page: shadcn's floating container padding, re-set to
  `p-(--sb-pad) pr-0` (`CARD`).
- **Corners R = r + P.** The rows inside are P from the card's edge
  with radius r, so the card's corners are concentric with theirs.
- **The edge is a shadow, not a border.** shadcn's floating card has a
  1px border; it's removed (`border-0!`) because it would push
  everything inside 1px off its line (measured: icons at 25, not 24).
  A layered shadow draws the edge (a 1px ring at 6% plus a soft drop; in
  dark, a 1px ring at 8% white). Forced-colors mode, which drops
  shadows, gets an `outline`, which takes no space.
- **Surfaces:** the window (the provider) is `bg-sidebar`, the card is
  `bg-background`, and the page sits on the window's tint
  (`SidebarInset` is transparent).
- The card's classes reach shadcn's inner element through the
  container: `[&>[data-slot=sidebar-inner]]:…`, with `!` where shadcn's
  own `group-data-[variant=floating]:` rules would otherwise win.

## The lines

Measured from **the card's** left edge:

| Line        | Formula           | Default | What sits on it                                                         |
| ----------- | ----------------- | ------- | ----------------------------------------------------------------------- |
| left spine  | xₛ = P + pₓ + i/2 | 24px    | the **centre** of every icon, the search icon, the monogram, the avatar |
| text edge   | xₑ = xₛ + i/2 + g | 40px    | the **start** of every label, the search text, the workspace name       |
| right spine | xᵣ = W − xₛ       | 216px   | the **centre** of the hide button and the search's "/" key              |

And one horizontal line: the card's header is a band H, P below the
window's top, so its centre is at P + H/2. **The page's top bar is
H + 2P tall** (`--sb-top`), so its centre is the same line.

## The search field is a row

`FIELD`: h tall, inset pₓ, gap g, radius r, its search icon in a `SLOT`
on the spine, its text on the text edge, the "/" key in a `SLOT` on the
right spine. Its edge is a shadow ring, its focus a wider ring.

- Typing filters the links by name; groups left empty drop out; with no
  match, one line ("No pages match …", a `role="status"`) starts on the
  text edge.
- **"/"** anywhere on the page jumps to the field (unless the person is
  already typing, or the card is hidden). **Esc** clears it.

## Levels

A row with `to` (Analytics, Billing in the demo) opens a **deeper list in
place of the main one**: a back row, then that level's links. The header
and the search stay put; only the list changes.

- **The back row** is a row like any other: the back arrow in the icon
  slot (on xₛ), the level's name on the text edge in 14/500. Its name is
  "Back to the main list"; a polite live region says the level opened.
- **A row that opens a level** is a button with an arrow-right chevron in
  a `SLOT` on the right spine, always shown (it means "go"). It's never
  the current page; only links are.
- **The swap is a cross-fade with a nudge**: both lists sit in one grid
  cell for the 200ms. The new one fades in from P (8px) on the side
  you're heading to; the old one fades out drifting P the other way.
  Deeper comes from the right, back from the left. `LEVEL_MOTION` in
  `sidebar-vars.ts` holds the duration, curve and nudge.
- **Why not a full slide** (like the drill-in sidebar): this is a short
  hop between a list and its sub-list, opened often, inside a card. A
  200ms swap with an 8px drift reads as "this list became that one"
  without carrying the whole panel across.
- **Focus**: into a level, it moves to the back row; back out, to the row
  that opened it (`data-to`). Search clears on every move.
- **Reduced motion**: the lists only cross-fade (120ms); nothing drifts.

## Two traps

1. **Portals.** On phones (below `md`) shadcn renders the sidebar in a
   Sheet, a portal outside `SidebarProvider`: no card there, a plain
   sheet. So `SIDEBAR_VARS` is applied twice: on the provider and on a
   `display: contents` wrapper inside `<Sidebar>`. Keep both.
2. **The sidebar is inside the block, not pinned to the window.**
   `<Sidebar className="absolute h-full">` in a `relative h-svh
overflow-hidden` provider, so the block can sit in any box.

## Behaviour

- The header's button (on the right spine), ⌘/Ctrl+B or the hover rail
  hides the card; it slides off on the drawer curve.
- **The top bar's sidebar button shows only when it's needed:** while
  the card is hidden, and on phones. Otherwise the card's own button
  does the job, and the page title starts on pₓ to match.

## Type and colour

- Three sizes, two weights: links and search 14/400, names (workspace,
  person, page title) 14/500, the group heading 12/400.
- Active = colour and background, never weight.
- No dividers: grouping is space; the card's edge is a shadow.

## Motion

| What                            | Motion                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| Hide / show (button, ⌘B, rail)  | `left`/`width`, 200ms, `cubic-bezier(0.32, 0.72, 0, 1)` on the container **and** the gap  |
| Opening / leaving a level       | cross-fade + 8px drift (P), 200ms, `cubic-bezier(0.32, 0.72, 0, 1)`; reduced: fade, 120ms |
| Filtering                       | none: rows appear and go at once (typing is fast)                                         |
| Rows, buttons, field focus ring | colour / shadow only                                                                      |

`motion-reduce:transition-none` on the hide/show (both parts).

## Changing it safely

| You want to…                | Do this                                               | Not this                                         |
| --------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| Bigger icons / taller rows  | `--sb-icon` / `--sb-row`                              | `size-5`, `h-9`                                  |
| More room around the card   | `--sb-pad` (margin, corners, rows and top bar follow) | `p-3` on the container, or `m-2` on the card     |
| A wider card                | `--sb-card`                                           | `--sidebar-width`, or `w-72` on `<Sidebar>`      |
| Rounder corners             | `--sb-radius` (R = r + P follows)                     | `rounded-2xl` on the card                        |
| A visible card edge         | a stronger ring in `CARD`'s shadow                    | a `border` (moves everything 1px)                |
| Another field (e.g. filter) | build it from `FIELD` + `SLOT`                        | shadcn's `SidebarInput` (`h-8`, its own padding) |
| A new kind of row           | `ROW` + `SLOT`                                        | shadcn's `h-8 px-2 gap-2`                        |

Limits: **i ≤ h**, the avatar (1.5i) ≤ h, P ≤ h/2.

## Checking alignment

Leading icons carry `data-spine="left"`; the hide button and the "/" key
`data-spine="right"`. Paste this in the browser console with the card
showing:

```js
const card = document.querySelector('[data-slot="sidebar-inner"]');
const win = document.querySelector('[data-slot="sidebar-wrapper"]');
const c = card.getBoundingClientRect();
const w = win.getBoundingClientRect();
const centres = (side) => [
  ...new Set(
    [...card.querySelectorAll(`[data-spine="${side}"]`)].map((el) => {
      const r = el.getBoundingClientRect();
      return Math.round(r.left + r.width / 2 - c.left);
    })
  ),
];
const mid = (el) => {
  const r = el.getBoundingClientRect();
  return Math.round(r.top + r.height / 2 - w.top);
};
console.log("margin", Math.round(c.left - w.left), Math.round(c.top - w.top));
console.log("corners", getComputedStyle(card).borderTopLeftRadius);
console.log("left spine", centres("left"), "right spine", centres("right"));
console.log(
  "header / top bar centre",
  mid(card.querySelector('[data-slot="sidebar-header"]')),
  mid(document.querySelector('[data-slot="sidebar-inset"] header'))
);
```

With the defaults: margin `8 8`, corners `14px`, left spine `[24]`, right
spine `[216]`, header / top bar centre `32 32`.

## Don't

- Don't slide the whole list across for a level change, or fade without
  the drift: the drift says which way you went.
- Don't let the deeper level change the header, the search or the lines:
  only the list swaps.

- Don't edit `components/ui/sidebar.tsx`. Override at the call site.
- Don't give the card a border; don't set `--sidebar-width`.
- Don't change the top bar's height by hand: it's H + 2P so its centre
  meets the card's header.
- Don't use a fixed size (`h-8`, `px-2`, `size-4`) inside the sidebar.
- Don't make the active row bold, and don't add dividers.
- Don't remove the second `SIDEBAR_VARS` (the `contents` wrapper): the
  phone drawer loses every size.
