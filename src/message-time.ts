/**
 * The time under a bubble — hour:minute, 24-hour, the reader's local time, as the agent
 * dashboards show it ("09:05"). The day is the divider's, never the bubble's.
 */
export function messageClock(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** How long an answer took, from the question it answered: "8.4 s", "1 m 12 s" — or "" when it can't say. */
export function replyDuration(askedIso: string | null | undefined, answeredIso: string | null | undefined): string {
  if (!askedIso || !answeredIso) return "";
  const seconds = (new Date(answeredIso).getTime() - new Date(askedIso).getTime()) / 1000;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 3600) return "";
  if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
  return `${Math.floor(seconds / 60)} m ${Math.round(seconds % 60)} s`;
}
