import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hoursOn, SERVICES } from '../public/clinic-data.js';
import { blocksOf, openSlots, readDay, slotProblem, takenInDiary } from '../lib/schedule.mjs';

// Monday 4 January 2027, 08:00 in Lagos.
const now = new Date('2027-01-04T07:00:00Z');

test('every slot offered can be requested, for every service', () => {
  for (const { minutes } of SERVICES) {
    const slots = openSlots({ minutes, now });
    assert.ok(slots.length > 0);
    slots.forEach(({ time: id }) => assert.equal(slotProblem(id, minutes, { now }), null));
  }
});

test('slots stay inside opening hours, on open days, on free blocks, at most three a day', () => {
  const slots = openSlots({ minutes: 90, now });
  const perDay = {};
  for (const { time: id } of slots) {
    const [date, time] = id.split(' ');
    const [opens, closes] = hoursOn(readDay(date));
    const start = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    assert.ok(start >= opens && start + 90 <= closes);
    assert.ok(blocksOf(id, 90).every((block) => !takenInDiary(block)));
    perDay[date] = (perDay[date] ?? 0) + 1;
  }
  assert.ok(Object.values(perDay).every((count) => count <= 3));
});

test('Sundays and public holidays have no slots', () => {
  const lateDecember = new Date('2026-12-31T08:00:00Z');
  for (const fromDate of ['2027-01-01', '2027-01-03']) {
    assert.deepEqual(openSlots({ minutes: 30, fromDate, days: 1, now: lateDecember }), []);
  }
});

test('the clinic day follows Lagos, not UTC', () => {
  // 23:30 UTC on Sunday is 00:30 on Monday in Lagos.
  const [first] = openSlots({ minutes: 30, now: new Date('2027-01-03T23:30:00Z') });
  assert.match(first.time, /^2027-01-04 /);
  assert.match(first.in_words, /^Monday 4 January at \d\d:\d\d$/);
});

test('mornings end before noon and afternoons start at noon', () => {
  assert.ok(openSlots({ minutes: 30, partOfDay: 'morning', now }).every(({ time }) => time.slice(11) < '12:00'));
  assert.ok(openSlots({ minutes: 30, partOfDay: 'afternoon', now }).every(({ time }) => time.slice(11) >= '12:00'));
});

test('a held block closes every appointment that covers it', () => {
  const [{ time: id }] = openSlots({ minutes: 60, now });
  const [, second] = blocksOf(id, 60);
  assert.match(slotProblem(id, 60, { now, isHeld: (block) => block === second }), /no longer open/);
});

test('bad times are refused', () => {
  const refused = ['', 'tomorrow', '2027-02-30 09:00', '2027-01-04 25:00', '2027-01-04 09:15', '2027-01-04 16:45', '2027-01-04 08:30', '2027-01-04 09:00', '2027-06-01 10:00', '2026-12-30 10:00'];
  refused.forEach((id) => assert.ok(slotProblem(id, 30, { now }), id));
});
