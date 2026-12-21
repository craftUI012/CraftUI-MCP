// The Claude Code session the home page replays (components/home/session-replay.tsx).
//
// Everything craftUI says is real: the tool calls, their answers and the
// install output were taken from the live server on 2026-12-21 (search_items
// and get_item on https://mcp.craftui.space/mcp, and shadcn's file list from
// https://www.craftui.space/r/hero-section-03.json). `pnpm smoke` checks the
// search still puts the Artwork fan hero first and the install line is the
// same, so the replay can't drift from the server.
//
// Timings are real speed: tool times are measured (search 118 to 372ms,
// get_item 378ms); thinking, typing and the shadcn install are typical
// times, not one recorded run.

export const REPLAY_ITEM = "hero-section-03";

export const REPLAY_INSTALL = `npx shadcn@latest add https://www.craftui.space/r/${REPLAY_ITEM}.json`;

export type ReplayStep =
  // The user's request, typed at `charMs` per character.
  | { charMs: number; kind: "prompt"; text: string }
  // Claude thinking: a status line while it lasts, then gone.
  | { kind: "think"; ms: number }
  // Claude's words, streamed.
  | { kind: "text"; text: string }
  // A tool call: header at once, a spinner for `runMs`, then the result.
  // `installs`: when it finishes, the page in the browser pane updates.
  | {
      args: string;
      installs?: boolean;
      kind: "tool";
      name: string;
      result: string[];
      runMs: number;
      server?: string;
    };

// Claude Code streams text at roughly this speed.
export const STREAM_CHARS_PER_SECOND = 180;

export const REPLAY_STEPS: ReplayStep[] = [
  {
    charMs: 42,
    kind: "prompt",
    text: "Add a hero to our print shop's home page. Use a free craftUI one.",
  },
  { kind: "think", ms: 1600 },
  {
    args: 'query: "hero for a print shop home page", price: "free", goal: "home page for an art print shop"',
    kind: "tool",
    name: "search_items",
    result: [
      "20 matches · page 1 of 7",
      "Artwork fan hero (hero-section-03) · free · templates",
      "Word wheel (word-wheel) · free · blocks",
      "Case study hero (hero-section-05) · free · templates",
    ],
    runMs: 240,
    server: "craftUI",
  },
  { kind: "think", ms: 1300 },
  {
    kind: "text",
    text: "The Artwork fan hero is made for print shops: a fan of artworks that turn over to show the artist and the price. Getting its code.",
  },
  { kind: "think", ms: 900 },
  {
    args: `item: "${REPLAY_ITEM}"`,
    kind: "tool",
    name: "get_item",
    result: [
      `Artwork fan hero (${REPLAY_ITEM}, free)`,
      "Install, usage, 9 props, 1 file, DESIGN.md",
    ],
    runMs: 380,
    server: "craftUI",
  },
  { kind: "think", ms: 1400 },
  {
    args: REPLAY_INSTALL,
    kind: "tool",
    name: "Bash",
    result: [
      "✔ Checking registry.",
      "✔ Created 2 files:",
      `  - components/sections/${REPLAY_ITEM}/${REPLAY_ITEM}.tsx`,
      `  - components/sections/${REPLAY_ITEM}/DESIGN.md`,
    ],
    runMs: 5200,
  },
  { kind: "think", ms: 1200 },
  {
    args: "app/page.tsx",
    installs: true,
    kind: "tool",
    name: "Update",
    result: [
      `+ import HeroSection03 from "@/components/sections/${REPLAY_ITEM}/${REPLAY_ITEM}";`,
      "+ <HeroSection03 />",
    ],
    runMs: 300,
  },
  { kind: "think", ms: 1100 },
  {
    kind: "text",
    text: "Done. The hero opens app/page.tsx with its demo artworks. Pass your prints through its artworks prop; DESIGN.md has the rules for changing its look.",
  },
];

export interface ScheduledStep {
  end: number;
  start: number;
  step: ReplayStep;
}

const durationOf = (step: ReplayStep) => {
  switch (step.kind) {
    case "prompt": {
      // Typing, then a beat before Enter.
      return step.text.length * step.charMs + 500;
    }
    case "think": {
      return step.ms;
    }
    case "text": {
      return (step.text.length / STREAM_CHARS_PER_SECOND) * 1000;
    }
    default: {
      return step.runMs;
    }
  }
};

export const scheduleSteps = (steps: ReplayStep[]) => {
  let at = 400;
  return steps.map((step): ScheduledStep => {
    const start = at;
    at += durationOf(step);
    return { end: at, start, step };
  });
};
