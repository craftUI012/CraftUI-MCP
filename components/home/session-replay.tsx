"use client";

import { RotateCcwIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CRAFTUI_ORIGIN } from "@/constants/site";
import { cn } from "@/lib/utils";

import type { ReplayStep, ScheduledStep } from "./replay-session";
import { REPLAY_ITEM, REPLAY_STEPS, scheduleSteps } from "./replay-session";

// The home page hero: a recorded Claude Code session with craftUI, replayed
// at real speed (components/home/replay-session.ts). Left, the session;
// right, the user's site, where the installed hero appears live: craftUI's
// own preview of it in an iframe, drawn at desktop width and scaled to fit.
//
// It starts when it first comes into view. Everything is derived from the
// time since start, so Replay just resets the clock. With reduced motion it
// shows the finished session and the hero at once.

const SCHEDULE = scheduleSteps(REPLAY_STEPS);
const TOTAL = SCHEDULE.at(-1)?.end ?? 0;
const INSTALLED_AT =
  SCHEDULE.find(({ step }) => step.kind === "tool" && step.installs)?.end ??
  TOTAL;
// The width the preview is drawn at before scaling: a laptop. Panes
// narrower than PHONE_WIDTH draw it at their own width instead, so phones
// see the hero's phone layout, as the user's site would.
const PAGE_WIDTH = 1280;
const PHONE_WIDTH = 640;

const useReducedMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(query.matches);
    const update = () => setReduce(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduce;
};

const useClock = (running: boolean, runId: number) => {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) {
      return;
    }
    setElapsed(0);
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const next = now - startedAt;
      setElapsed(next);
      if (next < TOTAL) {
        frame = requestAnimationFrame(tick);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [running, runId]);
  return elapsed;
};

const Spinner = () => (
  <span
    aria-hidden
    className="bg-muted-foreground inline-block size-2 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
  />
);

const Dot = ({ className }: { className?: string }) => (
  <span
    aria-hidden
    className={cn("inline-block size-2 shrink-0 rounded-full", className)}
  />
);

const StepView = ({
  elapsed,
  scheduled,
}: {
  elapsed: number;
  scheduled: ScheduledStep;
}) => {
  const { start, end, step } = scheduled;
  const progress = Math.min(1, (elapsed - start) / Math.max(1, end - start));
  const done = elapsed >= end;

  switch (step.kind) {
    case "prompt": {
      const typed = Math.min(
        step.text.length,
        Math.floor((elapsed - start) / step.charMs)
      );
      return (
        <div className="bg-background/60 dark:bg-background/30 flex gap-3 rounded-md px-3 py-2.5">
          <span aria-hidden className="text-muted-foreground">
            &gt;
          </span>
          <p className="text-foreground">
            {step.text.slice(0, typed)}
            {typed < step.text.length && (
              <span
                aria-hidden
                className="bg-foreground ml-px inline-block h-[1.1em] w-[0.55em] translate-y-[0.2em]"
              />
            )}
          </p>
        </div>
      );
    }
    case "think": {
      return done ? null : (
        <p className="text-muted-foreground flex items-center gap-3 px-3">
          <Spinner />
          Thinking…
        </p>
      );
    }
    case "text": {
      return (
        <p className="text-foreground flex gap-3 px-3">
          <Dot className="bg-foreground mt-[0.45em]" />
          <span>{step.text.slice(0, Math.ceil(step.text.length * progress))}</span>
        </p>
      );
    }
    default: {
      return <ToolView done={done} step={step} />;
    }
  }
};

const ToolView = ({
  done,
  step,
}: {
  done: boolean;
  step: Extract<ReplayStep, { kind: "tool" }>;
}) => (
  <div className="flex flex-col gap-1 px-3">
    <p className="flex gap-3">
      {done ? (
        <Dot className="mt-[0.45em] bg-emerald-600 dark:bg-emerald-400" />
      ) : (
        <span className="mt-[0.45em]">
          <Spinner />
        </span>
      )}
      <span className="min-w-0">
        {step.server ? (
          <span className="text-foreground font-medium">
            {step.server} · {step.name}
            <span className="text-muted-foreground font-normal"> (MCP)</span>
          </span>
        ) : (
          <span className="text-foreground font-medium">{step.name}</span>
        )}
        <span className="text-muted-foreground [overflow-wrap:anywhere]">({step.args})</span>
      </span>
    </p>
    {done && (
      <div className="text-muted-foreground flex gap-2 pl-5">
        <span aria-hidden>└</span>
        <div className="min-w-0">
          {step.result.map((line) => (
            <p
              key={line}
              className={cn(
                "whitespace-pre-wrap [overflow-wrap:anywhere]",
                line.startsWith("+") && "text-emerald-700 dark:text-emerald-400"
              )}
            >
              {line}
            </p>
          ))}
        </div>
      </div>
    )}
  </div>
);

const SessionPane = ({ elapsed }: { elapsed: number }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const visible = SCHEDULE.filter(({ start }) => elapsed >= start);

  // Keep the newest line in view, as a terminal does.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  });

  return (
    <div
      ref={scroller}
      className="no-scrollbar flex h-full flex-col gap-4 overflow-y-auto p-4 font-mono text-sm leading-relaxed md:p-5"
    >
      {visible.map((scheduled, index) => (
        <StepView
          // The steps never reorder.
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed script
          key={index}
          elapsed={elapsed}
          scheduled={scheduled}
        />
      ))}
    </div>
  );
};

const BrowserPane = ({
  installed,
  runId,
}: {
  installed: boolean;
  runId: number;
}) => {
  const frame = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ scale: 0.5, width: PAGE_WIDTH });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const box = frame.current;
    if (!box) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const paneWidth = entry.contentRect.width;
      const width = paneWidth < PHONE_WIDTH ? paneWidth : PAGE_WIDTH;
      setView({ scale: paneWidth / width, width });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => setLoaded(false), [runId]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <span className="bg-muted text-muted-foreground w-full max-w-72 truncate rounded-md px-3 py-1 font-mono text-sm">
          localhost:3000
        </span>
      </div>
      <div
        ref={frame}
        className="bg-background relative min-h-0 flex-1 overflow-hidden rounded-b-[inherit]"
      >
        <p
          className={cn(
            "text-muted-foreground absolute inset-0 flex items-center justify-center p-6 text-center transition-opacity duration-300",
            installed && loaded && "opacity-0"
          )}
        >
          {installed ? "Compiling…" : "Nothing on the home page yet."}
        </p>
        {installed && (
          <iframe
            key={runId}
            title="The installed Artwork fan hero, live"
            src={`${CRAFTUI_ORIGIN}/preview/${REPLAY_ITEM}`}
            onLoad={() => setLoaded(true)}
            className={cn(
              "absolute top-0 left-0 origin-top-left border-0 transition-opacity duration-500 ease-out",
              loaded ? "opacity-100" : "opacity-0"
            )}
            style={{
              height: `${100 / view.scale}%`,
              transform: `scale(${view.scale})`,
              width: view.width,
            }}
          />
        )}
      </div>
    </div>
  );
};

export const SessionReplay = ({ className }: { className?: string }) => {
  const stage = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [started, setStarted] = useState(false);
  const [runId, setRunId] = useState(0);
  const elapsed = useClock(started && !reduce, runId);
  const now = reduce ? TOTAL : elapsed;

  useEffect(() => {
    const box = stage.current;
    if (!box) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const replay = useCallback(() => setRunId((id) => id + 1), []);
  const finished = now >= TOTAL;
  const summary = useMemo(
    () =>
      REPLAY_STEPS.flatMap((step) =>
        step.kind === "prompt" || step.kind === "text"
          ? [step.text]
          : step.kind === "tool"
            ? [`${step.name}(${step.args})`]
            : []
      ).join(" "),
    []
  );

  return (
    <figure ref={stage} className={cn("flex flex-col gap-3", className)}>
      <div className="bg-muted/60 dark:bg-muted/40 shadow-card grid overflow-hidden rounded-xl lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div aria-hidden className="h-96 md:h-[28rem] lg:h-[34rem]">
          <div className="text-muted-foreground px-5 pt-4 text-sm">
            Claude Code · print-shop
          </div>
          <div className="h-[calc(100%-2.25rem)]">
            <SessionPane elapsed={now} />
          </div>
        </div>
        <div className="bg-background shadow-card m-2 h-80 rounded-lg md:h-[26rem] lg:m-3 lg:ml-0 lg:h-auto">
          <BrowserPane installed={now >= INSTALLED_AT} runId={runId} />
        </div>
      </div>
      <figcaption className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>
          A Claude Code session with craftUI, replayed at real speed. The tool
          answers are the server's own.
        </span>
        <span className="sr-only">Transcript: {summary}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={replay}
          disabled={!(finished && started) || reduce}
        >
          <RotateCcwIcon data-icon="inline-start" />
          Replay
        </Button>
      </figcaption>
    </figure>
  );
};
