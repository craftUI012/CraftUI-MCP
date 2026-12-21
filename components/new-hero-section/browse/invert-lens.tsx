"use client";

import { animate, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/* ─────────────────────────────────────────────────────────
 * INVERT LENS: the navbar hover (picked from six motion studies:
 * ink wipe, bloom, letter roll, draw line, invert lens, focus pull).
 *
 * One foreground-coloured lens per group. Under it sits an
 * inverted copy of the row, so text flips colour exactly at
 * the lens edge, mid-slide included.
 *
 *   enter   lens opens from 90% of the item, opacity 0 → 1 (~180ms)
 *   move    lens glides to the next item, no bounce (<300ms); gaps
 *           keep it where it is, so it never blinks
 *   press   lens tucks in 1.5% a side (≈ scale 0.97), standing in for
 *           the button press
 *   leave   lens shrinks back to 90% and fades out (130ms, ease-out)
 *   return  pointing back in while it closes picks it up where it
 *           is, instead of restarting the open
 *
 * Timings follow web-animation-design (audited 2026-11-25): navbar
 * hover is seen many times a day, so every phase stays short.
 *
 * The copy is a DOM clone of the row, refreshed whenever the row
 * changes (active tab, signed in, admin links), so it always lines
 * up with the real items without restating their styles.
 * ───────────────────────────────────────────────────────── */

const LENS = {
  // Exit: about 20% faster than the open, ease-out-quint.
  close: { duration: 0.13, ease: [0.23, 1, 0.32, 1] as const },
  glide: { bounce: 0, type: "spring" as const, visualDuration: 0.16 },
  open: { bounce: 0, type: "spring" as const, visualDuration: 0.16 },
  press: { bounce: 0, type: "spring" as const, visualDuration: 0.1 },
  // Share of the item's size tucked in per side while pressed.
  pressInset: 0.015,
  // Px, the items' rounded-md.
  radius: 6,
  release: { bounce: 0, type: "spring" as const, visualDuration: 0.15 },
  // Share of the item's size trimmed per side when the lens is hidden:
  // it opens from, and closes to, a smaller lens, never a line.
  restInset: 0.05,
};

const INSTANT = { duration: 0 };

const HIDDEN = "inset(50% 50% 50% 50%)";

/**
 * Wraps a row of links and buttons with the invert lens. Every `a` or
 * `button` in it is an item; `className` styles the row itself.
 */
export const InvertLensGroup = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => {
  const wrap = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLElement | null>(null);
  // True from leave until the close finishes; a return in that window
  // carries on from the lens's current shape.
  const closing = useRef(false);
  const reduced = useReducedMotion();

  // Keep the inverted copy in step with the row.
  useLayoutEffect(() => {
    const source = row.current;
    const target = lens.current;
    if (!(source && target)) {
      return;
    }
    const copy = () => {
      const clone = source.cloneNode(true) as HTMLElement;
      for (const el of [clone, ...clone.querySelectorAll("[id]")]) {
        el.removeAttribute("id");
      }
      target.replaceChildren(clone);
    };
    copy();
    const observer = new MutationObserver(copy);
    observer.observe(source, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  // The item's box inside the group as a clip-path, shrunk toward its
  // middle by `shrink` (0 = the full item, 0.5 = a line through it).
  const clipFor = (item: HTMLElement, shrink = 0) => {
    const g = wrap.current?.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (!g) {
      return HIDDEN;
    }
    const dx = r.width * shrink;
    const dy = r.height * shrink;
    return `inset(${r.top - g.top + dy}px ${g.right - r.right + dx}px ${g.bottom - r.bottom + dy}px ${r.left - g.left + dx}px round ${LENS.radius}px)`;
  };

  const move = (
    to: { clipPath: string | string[]; opacity?: number | number[] },
    transition: object
  ) =>
    lens.current
      ? animate(lens.current, to, reduced ? INSTANT : transition)
      : undefined;

  const itemFrom = (target: EventTarget | null) => {
    const item =
      target instanceof Element
        ? target.closest<HTMLElement>("a,button")
        : null;
    return item && row.current?.contains(item) && !item.matches(":disabled")
      ? item
      : null;
  };

  return (
    <div
      ref={wrap}
      className="relative"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && current.current) {
          move(
            { clipPath: clipFor(current.current, LENS.pressInset) },
            LENS.press
          );
        }
      }}
      onPointerLeave={async (e) => {
        if (e.pointerType !== "mouse" || !current.current) {
          return;
        }
        closing.current = true;
        const close = move(
          { clipPath: clipFor(current.current, LENS.restInset), opacity: 0 },
          LENS.close
        );
        current.current = null;
        await close;
        // Only a close that ran to the end hides the lens; a return
        // during it has already set a current item.
        if (!current.current) {
          closing.current = false;
        }
      }}
      onPointerOver={(e) => {
        if (e.pointerType !== "mouse") {
          return;
        }
        const item = itemFrom(e.target);
        // Gaps between items keep the lens on the last one.
        if (!item || item === current.current) {
          return;
        }
        if (current.current || closing.current) {
          // Showing, or still closing: glide on from where it is.
          move({ clipPath: clipFor(item), opacity: 1 }, LENS.glide);
        } else {
          move(
            {
              clipPath: [clipFor(item, LENS.restInset), clipFor(item)],
              opacity: [0, 1],
            },
            LENS.open
          );
        }
        closing.current = false;
        current.current = item;
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "mouse" && current.current) {
          move({ clipPath: clipFor(current.current) }, LENS.release);
        }
      }}
    >
      <div
        ref={row}
        className={cn(
          // The lens is the only hover fill and the only press in the group:
          // a scaling button would slip out from under its copy. The fill
          // rule is !important because this project's dark: variant
          // outweighs it otherwise.
          "[&_:is(a,button):active]:scale-100 [&_:is(a,button):not([aria-current],[data-active],[data-current]):hover]:bg-transparent!",
          className
        )}
      >
        {children}
      </div>
      {/* The inverted copy, shown only through the lens. */}
      <div
        ref={lens}
        aria-hidden
        inert
        className="bg-foreground pointer-events-none absolute inset-0 [&_*]:border-transparent! [&_*]:bg-transparent! [&_*]:text-background! [&_*]:shadow-none! [&_*]:transition-none!"
        style={{ clipPath: HIDDEN, opacity: 0 }}
      />
    </div>
  );
};
