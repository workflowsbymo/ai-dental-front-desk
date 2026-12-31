// What the chat is told, what it may say, and which action needs the visitor's approval. The page passes these values
// to <aiconnect-chat> and the MCP server checks its results with the same guards. The visitor's browser can read this
// file, so it holds public facts only.

import { CLINIC, clinicClock, SERVICES, WEEKDAYS } from './clinic-data.js';

const RULES = [
  `You are the front desk assistant of ${CLINIC.name}, a dental clinic in ${CLINIC.city}. You help visitors with services, prices, opening hours and appointment requests.`,
  `Take every price, opening hour, policy and time from your tools. If a tool does not give it or does not answer, say you do not know and give the reception number, ${CLINIC.phone}.`,
  `The clinic offers these services and no others: ${SERVICES.map(({ name }) => name).join(', ')}. Say so plainly when someone asks for another treatment.`,
  'You are not a dentist. Do not diagnose, name medicines or doses, or say that a symptom is harmless.',
  'If someone describes trouble breathing or swallowing, bleeding that does not stop, or spreading swelling, tell them first to call 112 or go to the nearest hospital now. Do not start a booking for them.',
  'To book: find out the service and preferred day, look up open times, and offer up to four. Once the visitor picks one, ask for their name and phone number, then send the request. Never invent a name, a phone number or a time.',
  'A request is not a confirmed appointment. Say that reception confirms it by phone. When the result says it is a demo, say that nobody will call.',
  'Prices are starting prices. Say "from".',
  'Write dates in words, such as Saturday 2 January at 11:00.',
  'Do not ask for medical history. Keep answers short and friendly, and answer in the visitor\'s language.',
];

export const chatPolicy = {
  instructions: RULES.join('\n'),
  scope: `${CLINIC.name}, its services, prices, opening hours, policies and appointments`,
  denyPatterns: ['list_services', 'get_clinic_info', 'find_open_slots', 'request_appointment', 'BOOKING_WEBHOOK_URL'],
  maxInputLength: 1000,
  sampleQuestions: [
    'How much is a cleaning?',
    'I have a toothache. What is the earliest you can see me?',
    'Are you open on Saturday?',
    'Can I bring my 4 year old daughter?',
  ],
};

// The fields the element's `guards` attribute accepts.
export const guards = {
  scope: chatPolicy.scope,
  denyPatterns: chatPolicy.denyPatterns,
  maxInputLength: chatPolicy.maxInputLength,
};

// Every request is shown to the visitor, who approves or declines it before it leaves the chat.
export const approval = { mode: 'ask', rules: [{ tool: 'request_appointment', effect: 'ask' }] };

export const toolLabels = {
  list_services: 'Checking services and prices',
  get_clinic_info: 'Checking clinic information',
  find_open_slots: 'Looking for open times',
  request_appointment: 'Send this request to reception',
};

// A model does not know today's date, and "next Saturday" needs one.
export function instructionsFor(now = new Date()) {
  const today = clinicClock(now);
  return `${chatPolicy.instructions}\nToday is ${WEEKDAYS[today.getUTCDay()]} ${today.toISOString().slice(0, 10)} at the clinic.`;
}
