import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequestDesk, webhookSender } from '../lib/requests.mjs';
import { openSlots } from '../lib/schedule.mjs';

const start = new Date('2027-01-04T07:00:00Z');
const [first, second] = openSlots({ minutes: 30, now: start }).map(({ time }) => time);
const details = { serviceName: 'Cleaning', slotId: first, name: 'Ada Test', phone: '0800 000 0000' };

test('a demo request is held, unconfirmed and says it is a demo', async () => {
  const desk = createRequestDesk({ clockNow: () => start });
  const placed = await desk.place(details, 'a');
  assert.match(placed.reference, /^BSD-[A-Z2-9]{6}$/);
  assert.deepEqual([placed.status, placed.confirmed, placed.demo], ['requested', false, true]);
  assert.ok(desk.isHeld(first));
  assert.ok(!('phone' in placed) && !('name' in placed));
});

test('two copies of one call send one request and get one answer', async () => {
  const sent = [];
  const desk = createRequestDesk({ clockNow: () => start, send: async (request) => { sent.push(request); } });
  const [one, two] = await Promise.all([desk.place(details, 'same'), desk.place(details, 'same')]);
  assert.equal(sent.length, 1);
  assert.equal(one.reference, two.reference);
  assert.equal(sent[0].phone, details.phone);
  assert.equal(one.demo, false);
});

test('two visitors cannot take the same time', async () => {
  const desk = createRequestDesk({ clockNow: () => start });
  const [one, two] = await Promise.all([desk.place(details, 'a'), desk.place(details, 'b')]);
  assert.equal(one.status, 'requested');
  assert.match(two.error, /no longer open/);
  assert.equal((await desk.place({ ...details, slotId: second }, 'b')).status, 'requested');
});

test('a request that cannot be delivered books nothing and can be tried again', async (t) => {
  t.mock.method(console, 'error', () => {});
  let down = true;
  const desk = createRequestDesk({ clockNow: () => start, send: async () => { if (down) { throw new Error('down'); } } });
  assert.match((await desk.place(details, 'a')).error, /nothing was booked/);
  assert.ok(!desk.isHeld(first));
  down = false;
  assert.equal((await desk.place(details, 'a')).status, 'requested');
});

test('a hold ends after 30 minutes', async () => {
  let now = start;
  const desk = createRequestDesk({ clockNow: () => now });
  await desk.place(details, 'a');
  now = new Date(start.getTime() + 31 * 60_000);
  assert.ok(!desk.isHeld(first));
});

test('the webhook gets JSON, must be https, and an error status counts as not delivered', async () => {
  assert.equal(webhookSender(''), null);
  assert.throws(() => webhookSender('http://example.com/hook'), /https/);
  let body;
  await webhookSender('https://example.com/hook', async (_, options) => { body = JSON.parse(options.body); return new Response(); })({ reference: 'BSD-TEST' });
  assert.equal(body.reference, 'BSD-TEST');
  await assert.rejects(webhookSender('https://example.com/hook', async () => new Response('', { status: 500 }))({}), /500/);
});
