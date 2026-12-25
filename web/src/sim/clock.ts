/** Converts elapsed time into whole simulated days, dropping any backlog beyond one second. */
export function daysDue(elapsedMs: number, daysPerSecond: number, carry: number) {
  const due = carry + (Math.min(elapsedMs, 1000) / 1000) * daysPerSecond;
  const days = Math.floor(due);
  return { days, carry: due - days };
}
