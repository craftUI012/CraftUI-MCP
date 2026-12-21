// Numbers and dates for the dashboard. Fixed locale and UTC, so the server's
// render and the browser's are the same text (no clock read while
// rendering, no hydration mismatch).

const whole = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
  notation: "compact",
});
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const dayMonth = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthTime = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "short",
  timeZone: "UTC",
});

/** 1,284 in tables and figures under 10,000; 12.9K above. */
export const count = (value: number) =>
  value < 10_000 ? whole.format(value) : compact.format(value);

export const decimal = (value: number) => oneDecimal.format(value);

/** "38%", or "–" when there's nothing to divide by. */
export const percent = (part: number, whole: number) => {
  if (whole <= 0) {
    return "–";
  }
  const share = Math.round((part / whole) * 100);
  // Never round something into nothing (or into everything).
  if (share === 0 && part > 0) {
    return "<1%";
  }
  if (share === 100 && part < whole) {
    return ">99%";
  }
  return `${share}%`;
};

/** "Dec 19". */
export const day = (iso: string) => dayMonth.format(new Date(iso));

/** "Dec 19, 14:02" (UTC). */
export const moment = (iso: string) => dayMonthTime.format(new Date(iso));

/** "+12%" / "−8%" against the period before, or null when it had none. */
export const change = (now: number, before: number) => {
  if (before === 0) {
    return null;
  }
  const value = Math.round(((now - before) / before) * 100);
  return { text: `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}%`, value };
};
