// The clinic's diary. A slot is named by its clinic time, such as 2027-01-04 09:30, on a 30 minute grid.
// The demo diary marks a fixed share of blocks as taken, from a hash of the slot, so every server gives the same answer
// without a database. A real clinic replaces `takenInDiary` with a lookup in its own booking system.

import { clinicClock, clock, hoursOn, longDate } from '../public/clinic-data.js';

const BLOCK = 30;
const NOON = 12 * 60;
const DAY_MS = 86_400_000;
const TAKEN_PERCENT = 45;
export const NOTICE_MINUTES = 120;
export const BOOKING_DAYS = 60;
const MAX_SLOTS = 9;
const MAX_PER_DAY = 3;

const SLOT = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})$/;

// A calendar day as a Date at midnight UTC, or null for a day that does not exist, such as 2027-02-30.
export function readDay(text) {
  const day = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== text ? null : day;
}

export function takenInDiary(slotId) {
  let hash = 2166136261;
  for (const letter of slotId) {
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  }
  // The last step spreads neighbouring times, which differ by one letter.
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) % 100 < TAKEN_PERCENT;
}

// The 30 minute blocks an appointment covers.
export function blocksOf(slotId, minutes) {
  const [, date, hour, minute] = SLOT.exec(slotId);
  const start = Number(hour) * 60 + Number(minute);
  return Array.from({ length: Math.ceil(minutes / BLOCK) }, (_, index) => `${date} ${clock(start + index * BLOCK)}`);
}

// Why a slot cannot be requested, or null when it can.
export function slotProblem(slotId, minutes, { now = new Date(), isHeld = () => false } = {}) {
  const parts = SLOT.exec(slotId);
  const day = parts && readDay(parts[1]);
  if (!day) {
    return 'That is not a time from the list of open times.';
  }
  const start = Number(parts[2]) * 60 + Number(parts[3]);
  const hours = hoursOn(day);
  if (!hours || start < hours[0] || start + minutes > hours[1] || start % BLOCK !== 0) {
    return 'The clinic is not open for that appointment at that time.';
  }
  const minutesAhead = (day.getTime() + start * 60_000 - clinicClock(now).getTime()) / 60_000;
  if (minutesAhead < NOTICE_MINUTES || minutesAhead > BOOKING_DAYS * 24 * 60) {
    return `Appointments can be requested from 2 hours to ${BOOKING_DAYS} days ahead.`;
  }
  return blocksOf(slotId, minutes).some((block) => takenInDiary(block) || isHeld(block))
    ? 'That time is no longer open.'
    : null;
}

export function describeSlot(slotId) {
  return { time: slotId, in_words: `${longDate(slotId)} at ${slotId.slice(11)}` };
}

// Open slots from `fromDate` on, at most three a day so the visitor gets a choice of days.
export function openSlots({ minutes, fromDate, days = 14, partOfDay = 'any', now = new Date(), isHeld }) {
  const today = readDay(clinicClock(now).toISOString().slice(0, 10));
  const asked = fromDate ? readDay(fromDate) : today;
  const first = Math.max(asked.getTime(), today.getTime());
  const found = [];
  for (let offset = 0; offset < days && found.length < MAX_SLOTS; offset += 1) {
    const day = new Date(first + offset * DAY_MS);
    const hours = hoursOn(day);
    let onDay = 0;
    for (let start = hours?.[0]; hours && start < hours[1] && onDay < MAX_PER_DAY && found.length < MAX_SLOTS; start += BLOCK) {
      const wanted = partOfDay === 'any' || (partOfDay === 'morning') === (start < NOON);
      const slotId = `${day.toISOString().slice(0, 10)} ${clock(start)}`;
      if (wanted && !slotProblem(slotId, minutes, { now, isHeld })) {
        found.push(describeSlot(slotId));
        onDay += 1;
      }
    }
  }
  return found;
}
