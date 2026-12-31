// Takes appointment requests: checks the slot, holds it, and hands the request to the clinic.
// BOOKING_WEBHOOK_URL receives each request as JSON, so n8n, Zapier, Make or the clinic's own system can alert reception.
// Without it the app runs as a demo: nothing is sent anywhere, and the answer says so.
// Holds and keys live in this process's memory, which fits one server. Several servers need a shared store.

import { randomInt } from 'node:crypto';
import { SERVICES } from '../public/clinic-data.js';
import { blocksOf, describeSlot, slotProblem } from './schedule.mjs';

const HOLD_MS = 30 * 60_000;
const MAX_REMEMBERED = 1000;
const WEBHOOK_TIMEOUT_MS = 8000;
// No 0, 1, I or O, which are easy to mix up on the phone.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const newReference = () => `BSD-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`;

export function webhookSender(url, fetcher = fetch) {
  if (!url) {
    return null;
  }
  if (new URL(url).protocol !== 'https:') {
    throw new Error('BOOKING_WEBHOOK_URL must be an https address.');
  }
  return async (request) => {
    const response = await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`The booking webhook answered ${response.status}.`);
    }
  };
}

export function createRequestDesk({ send = null, clockNow = () => new Date() } = {}) {
  const holds = new Map(); // block -> when the hold ends
  const byKey = new Map(); // idempotency key -> { ends, answer }

  function forgetEnded(entries, now) {
    for (const [name, entry] of entries) {
      if ((entry.ends ?? entry) <= now) {
        entries.delete(name);
      }
    }
  }

  const isHeld = (block) => (holds.get(block) ?? 0) > clockNow().getTime();

  async function deliver({ slotId, service, name, phone, firstVisit, note }, blocks, key) {
    const request = { reference: newReference(), service: service.name, ...describeSlot(slotId) };
    if (send) {
      try {
        await send({ ...request, name, phone, first_visit: firstVisit, note, idempotency_key: key });
      } catch (error) {
        console.error('Appointment request not delivered:', error instanceof Error ? error.message : error);
        blocks.forEach((block) => holds.delete(block));
        byKey.delete(key);
        return { error: 'The request could not reach reception, so nothing was booked. Please try again or call the clinic.' };
      }
    }
    return { ...request, status: 'requested', confirmed: false, demo: !send };
  }

  // `key` names one approved call. A browser may send the same call twice, and both copies get the first one's answer.
  function place(details, key) {
    const now = clockNow();
    forgetEnded(holds, now.getTime());
    forgetEnded(byKey, now.getTime());
    const earlier = byKey.get(key);
    if (earlier) {
      return earlier.answer;
    }
    const service = SERVICES.find(({ name }) => name === details.serviceName);
    if (!service) {
      return Promise.resolve({ error: 'The clinic does not offer that service.' });
    }
    const problem = slotProblem(details.slotId, service.minutes, { now, isHeld });
    if (problem) {
      return Promise.resolve({ error: `${problem} Look up open times again and offer another one.` });
    }
    if (byKey.size >= MAX_REMEMBERED) {
      return Promise.resolve({ error: 'Too many requests are waiting right now. Please call the clinic.' });
    }
    const ends = now.getTime() + HOLD_MS;
    const blocks = blocksOf(details.slotId, service.minutes);
    blocks.forEach((block) => holds.set(block, ends));
    const entry = { ends, answer: null };
    byKey.set(key, entry);
    entry.answer = deliver({ ...details, service }, blocks, key);
    return entry.answer;
  }

  return { place, isHeld };
}
