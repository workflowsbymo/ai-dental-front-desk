// The clinic's MCP tools. Three only read. The fourth sends an appointment request, and the chat shows it to the
// visitor for approval first.

import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { checkToolResult } from '@tensorpass/aiconnect';
import { IDEMPOTENCY_KEY_META } from '@tensorpass/aiconnect/approval-token';
import { z } from 'zod';
import { CLINIC, clinicClock, clock, hoursOn, INFO, SERVICES, WEEKDAYS } from '../public/clinic-data.js';
import { guards } from '../public/chat-policy.js';
import { openSlots, readDay } from './schedule.mjs';

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
const service = z.enum(SERVICES.map(({ name }) => name)).describe(
  'The service, by its name. Urgent visit is for pain, swelling or a broken tooth.',
);
const day = z.string().max(10).refine((text) => readDay(text) !== null, 'Use a real date as YYYY-MM-DD, such as 2027-01-04.');

function answer(value) {
  const text = JSON.stringify(value);
  return checkToolResult(text, guards).ok ? { content: [{ type: 'text', text }] } : failure('This result is not available.');
}

const failure = (text) => ({ isError: true, content: [{ type: 'text', text }] });

function openingHours(now) {
  const today = clinicClock(now);
  const todayHours = hoursOn(today);
  return {
    today: `${WEEKDAYS[today.getUTCDay()]} ${today.toISOString().slice(0, 10)}`,
    today_hours: todayHours ? todayHours.map(clock).join(' to ') : 'closed',
    week: Object.fromEntries(CLINIC.hours.map((hours, index) => [WEEKDAYS[index], hours ? hours.map(clock).join(' to ') : 'closed'])),
    closed_every_year_on: CLINIC.closedDates.map((date) => `${date} (month-day)`),
  };
}

// `mayRequest` counts one appointment request against the visitor's limit and says whether it may go on.
export function clinicServer({ desk, clockNow = () => new Date(), mayRequest = () => true }) {
  const server = new McpServer({ name: 'dental-front-desk', version: '1.0.0' });

  server.registerTool('list_services', {
    title: 'Services and prices',
    description: 'List every service of the clinic with its starting price in US dollars (USD), its length in minutes and what it includes.',
    inputSchema: {},
    annotations: READ_ONLY,
  }, async () => answer(SERVICES.map(({ name, priceFrom, minutes, about }) => (
    { service: name, price_from_usd: priceFrom, minutes, about }
  ))));

  server.registerTool('get_clinic_info', {
    title: 'Clinic information',
    description: 'Get one topic of clinic information, with the reception phone number.',
    inputSchema: {
      topic: z.enum(['hours', ...Object.keys(INFO)]).describe(
        'hours: opening hours and closed days. location: address, parking and access. payment: how to pay, insurance and HMO plans. first_visit: what to bring. '
        + 'children: ages and guardians. cancellations: moving or cancelling. emergencies: when to go to hospital.',
      ),
    },
    annotations: READ_ONLY,
  }, async ({ topic }) => answer({
    topic, details: topic === 'hours' ? openingHours(clockNow()) : INFO[topic], reception_phone: CLINIC.phone,
  }));

  server.registerTool('find_open_slots', {
    title: 'Open appointment times',
    description: 'Find open times for one service, up to 9 over the 14 days from from_date and at most 3 a day. Times are clinic time in Lagos. '
      + 'An empty list means nothing is open: try a later from_date or any part of the day.',
    inputSchema: {
      service,
      from_date: day.optional().describe('First day to look at, as YYYY-MM-DD. Leave it out to start today.'),
      only_that_day: z.boolean().optional().describe('true to look at from_date alone, when the visitor named one day.'),
      part_of_day: z.enum(['any', 'morning', 'afternoon']).optional().describe('morning is before 12:00. Leave it out unless the visitor asked.'),
    },
    annotations: READ_ONLY,
  }, async ({ service: serviceName, from_date: fromDate, only_that_day: onlyThatDay, part_of_day: partOfDay }) => {
    const { minutes } = SERVICES.find(({ name }) => name === serviceName);
    return answer(openSlots({
      minutes, fromDate, days: onlyThatDay && fromDate ? 1 : 14, partOfDay, now: clockNow(), isHeld: desk.isHeld,
    }));
  });

  server.registerTool('request_appointment', {
    title: 'Send appointment request',
    description: 'Send an appointment request to reception, who confirm by phone. Call it only after the visitor chose a time from the open '
      + 'times and gave their own name and phone number.',
    inputSchema: {
      service,
      time: z.string().max(16).describe('The time field of the chosen open time, copied exactly, such as 2027-01-04 09:30.'),
      name: z.string().trim().min(2).max(80).describe('The name the visitor gave.'),
      phone: z.string().trim().max(20)
        .refine((text) => /^\+?[\d ()-]+$/.test(text) && text.replace(/\D/g, '').length >= 7, 'Give a phone number with at least 7 digits.')
        .describe('The phone number the visitor gave.'),
      first_visit: z.boolean().optional().describe('true for a first visit. Leave it out if the visitor did not say.'),
      note: z.string().trim().max(200).optional().describe('A short practical note, such as "needs step-free access". No medical history.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (args, extra) => {
    if (!mayRequest()) {
      return failure('Too many appointment requests came from this connection. Ask the visitor to try later or call the clinic.');
    }
    const key = String(extra._meta?.[IDEMPOTENCY_KEY_META] ?? randomUUID()).slice(0, 100);
    const placed = await desk.place({
      serviceName: args.service, slotId: args.time, name: args.name, phone: args.phone, firstVisit: args.first_visit, note: args.note,
    }, key);
    return placed.error ? failure(placed.error) : answer(placed);
  });

  return server;
}
