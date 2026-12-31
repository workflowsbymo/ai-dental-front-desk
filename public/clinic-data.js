// Everything the public may know about the clinic, in one place. The page draws its price list and hours from this
// file and the MCP tools answer from it, so the chat and the page never disagree.
// Bright Smile Dental is a fictional clinic. Its prices, address and phone number are made up.

export const CLINIC = {
  name: 'Bright Smile Dental',
  city: 'Lagos',
  phone: '+234 000 000 0000',
  currency: 'NGN',
  // Lagos keeps UTC+1 all year.
  utcOffsetMinutes: 60,
  // Opening hours by weekday, Sunday first, as minutes after midnight. null is closed.
  hours: [null, [540, 1020], [540, 1020], [540, 1020], [540, 1020], [540, 1020], [600, 840]],
  // Month and day of the public holidays the clinic closes on, every year.
  closedDates: ['01-01', '10-01', '12-25', '12-26'],
};

// The tools take a service by its name, because the chat's approval card shows a call's values as they are.
export const SERVICES = [
  { name: 'Check-up', priceFrom: 15000, minutes: 30, about: 'An exam of teeth and gums, with X-rays if needed.' },
  { name: 'Cleaning', priceFrom: 25000, minutes: 30, about: 'Scaling and polishing.' },
  { name: 'Filling', priceFrom: 30000, minutes: 60, about: 'Tooth-coloured filling, priced per tooth.' },
  { name: 'Extraction', priceFrom: 35000, minutes: 60, about: 'Removal of one tooth under local anaesthetic.' },
  { name: 'Root canal', priceFrom: 120000, minutes: 90, about: 'First session. The dentist confirms how many you need.' },
  { name: 'Whitening', priceFrom: 90000, minutes: 60, about: 'In-clinic whitening, after a check-up.' },
  { name: 'Braces consultation', priceFrom: 20000, minutes: 30, about: 'Options, timeline and a written quote.' },
  { name: 'Urgent visit', priceFrom: 20000, minutes: 30, about: 'For pain, swelling or a broken tooth. Treatment is priced separately.' },
];

export const INFO = {
  location: 'A fictional address: 12 Example Close, Lagos. Parking is free and the entrance is step-free.',
  payment: 'Card, bank transfer or cash, paid on the day. The clinic does not bill insurance or HMO plans, but gives a receipt you can claim with. Prices shown are starting prices; the dentist confirms the final price before any treatment.',
  first_visit: 'Arrive 10 minutes early and bring a list of any medicines you take. A first visit usually starts with a check-up.',
  children: 'Children are welcome from their first tooth. A parent or guardian stays with anyone under 18.',
  cancellations: 'Call reception at least 24 hours before to move or cancel. There is no fee with 24 hours of notice.',
  emergencies: 'For trouble breathing or swallowing, heavy bleeding that does not stop, or swelling that is spreading, call 112 or go to the nearest hospital now. For toothache or a broken tooth, ask for an urgent visit.',
};

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const clock = (minutes) => (
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
);

export const naira = (amount) => `₦${amount.toLocaleString('en-NG')}`;

// The clinic's wall clock as a Date read with the getUTC methods, so no visitor's or server's time zone gets in.
export const clinicClock = (now = new Date()) => new Date(now.getTime() + CLINIC.utcOffsetMinutes * 60_000);

// The opening hours of a clinic day, or null when it is closed.
export const hoursOn = (day) => (
  CLINIC.closedDates.includes(day.toISOString().slice(5, 10)) ? null : CLINIC.hours[day.getUTCDay()]
);

// 'Saturday 2 January' for a day, or for a time such as '2027-01-02 11:00'.
export function longDate(text) {
  const day = new Date(`${text.slice(0, 10)}T00:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${day.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })}`;
}
