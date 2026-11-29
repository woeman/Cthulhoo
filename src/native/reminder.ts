// The phone app's optional daily reminder: when to ring. Kept apart from the phone itself
// (./bridge) so the rule can be tested.

/** How many days ahead reminders are laid. A diver who stays away longer is left in peace. */
export const REMINDER_DAYS = 7;
/** The hour offered at first: after breakfast. */
export const REMINDER_HOUR = 8;
/** What the reminder says, one a day in turn. */
export const REMINDER_LINES = [
  'Today’s descent is waiting.',
  'Seven questions have risen from the deep.',
  'The water is still. Something below is not.',
  'Your lantern is lit. The deep is patient.',
  'The drowned city keeps a light on for you.',
  'A new dive. Rarer answers sink deeper.',
  'The tide has turned. Today’s dive is ready.',
];

/**
 * The next moments to ring, at `hour` o'clock by the phone's own clock: one a day for
 * `days` days. Today is left out once its hour has passed or its dive is done.
 */
export function reminderTimes(now: Date, hour: number, doneToday: boolean, days = REMINDER_DAYS): Date[] {
  const out: Date[] = [];
  for (let i = 0; out.length < days && i <= days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, 0, 0, 0);
    if (i === 0 && (doneToday || at.getTime() <= now.getTime())) continue;
    out.push(at);
  }
  return out;
}

/** An hour as a phone would say it: "8 am", "12 noon", "9 pm". */
export function hourLabel(hour: number): string {
  if (hour === 0) return '12 midnight';
  if (hour === 12) return '12 noon';
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`;
}
