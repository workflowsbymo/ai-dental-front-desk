// Gives the chat its settings and draws the parts of the page that come from the clinic's data.

import { approval, guards, instructionsFor, toolLabels } from './chat-policy.js';
import { clinicClock, clock, hoursOn, CLINIC, dollars, INFO, SERVICES, WEEKDAYS } from './clinic-data.js';
import { SITE_KEY } from './site-config.js';

const DAY_MS = 86_400_000;
const byId = (id) => document.getElementById(id);

// Text only ever enters the page through textContent.
function element(tag, { text, className } = {}, children = []) {
  const node = document.createElement(tag);
  if (text !== undefined) {
    node.textContent = text;
  }
  if (className) {
    node.className = className;
  }
  node.append(...children);
  return node;
}

// The card under an answer once a request went through, drawn from the tool's result and not from the model's words.
function requestCard(turn) {
  const sent = turn.tools.filter(({ call, result }) => call.name === 'request_appointment' && result);
  const details = sent.map(({ result }) => {
    try {
      return JSON.parse(result);
    } catch {
      return null; // A refused, declined or interrupted request answers in words.
    }
  }).filter((detail) => detail?.status === 'requested');
  if (!details.length) {
    return null;
  }
  return element('div', {}, details.map((detail) => element('div', { className: 'ticket' }, [
    element('p', { className: 'ticket-state', text: detail.demo ? 'Demo request, not sent to anyone' : 'Requested, waiting for reception' }),
    element('p', { className: 'ticket-when', text: detail.in_words }),
    element('p', { className: 'ticket-what', text: `${detail.service} · ${detail.reference}` }),
  ])));
}

function setUpChat() {
  const chat = document.querySelector('aiconnect-chat');
  chat.setAttribute('system', instructionsFor());
  chat.setAttribute('guards', JSON.stringify(guards));
  chat.setAttribute('tool-labels', JSON.stringify(toolLabels));
  if (SITE_KEY) {
    chat.setAttribute('site-key', SITE_KEY);
  }
  chat.approval = approval;
  chat.renderToolResults = requestCard;
}

function receptionStatus(now = new Date()) {
  const local = clinicClock(now);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const today = hoursOn(local);
  if (today && minute >= today[0] && minute < today[1]) {
    return { open: true, text: `Reception is open until ${clock(today[1])}` };
  }
  for (let offset = today && minute < today[0] ? 0 : 1; offset < 14; offset += 1) {
    const day = new Date(local.getTime() + offset * DAY_MS);
    const hours = hoursOn(day);
    if (hours) {
      const name = offset === 0 ? 'today' : WEEKDAYS[day.getUTCDay()];
      return { open: false, text: `Reception is closed until ${name} ${clock(hours[0])}. The chat is open.` };
    }
  }
  return { open: false, text: 'Reception is closed. The chat is open.' };
}

function drawStatus() {
  const { open, text } = receptionStatus();
  const status = byId('status');
  status.textContent = text;
  status.classList.toggle('is-open', open);
}

// Sixteen teeth along the upper arch, as on a dentist's chart, with the sore one marked.
function drawArch() {
  const NS = 'http://www.w3.org/2000/svg';
  const COUNT = 16;
  const SORE = 11;
  const arch = byId('arch');
  // Equal steps along the curve, not equal angles, which would crowd the teeth at the sides.
  const steps = Array.from({ length: 721 }, (_, step) => Math.PI * (1 - step / 720));
  const along = [0];
  for (let step = 1; step < steps.length; step += 1) {
    along.push(along[step - 1] + Math.hypot(
      216 * (Math.cos(steps[step]) - Math.cos(steps[step - 1])), 186 * (Math.sin(steps[step]) - Math.sin(steps[step - 1])),
    ));
  }
  for (let index = 0; index < COUNT; index += 1) {
    const angle = steps[along.findIndex((length) => length >= (along.at(-1) * (index + 0.5)) / COUNT)];
    const fromMiddle = Math.abs(index - (COUNT - 1) / 2) / (COUNT / 2);
    const width = 33 + fromMiddle * 2;
    const height = 48 - fromMiddle * 6;
    const x = 260 + Math.cos(angle) * 216;
    const y = 226 - Math.sin(angle) * 186;
    const tooth = document.createElementNS(NS, 'rect');
    const turn = 90 - (Math.atan2(Math.sin(angle) / 186, Math.cos(angle) / 216) * 180) / Math.PI;
    Object.entries({
      x: -width / 2, y: -height / 2, width, height, rx: 13, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})`,
    }).forEach(([name, value]) => tooth.setAttribute(name, value));
    tooth.classList.add('tooth');
    tooth.classList.toggle('is-sore', index === SORE);
    arch.append(tooth);
  }
}

function drawPrices() {
  byId('price-list').append(...SERVICES.map(({ name, priceFrom, minutes, about }) => element('li', {}, [
    element('h3', { text: name }),
    element('p', { className: 'price', text: `from ${dollars(priceFrom)}` }),
    element('p', { className: 'about', text: `${about} ${minutes} minutes.` }),
  ])));
}

function drawVisit() {
  const weekFromMonday = [1, 2, 3, 4, 5, 6, 0];
  document.querySelector('#hours tbody').append(...weekFromMonday.map((weekday) => {
    const hours = CLINIC.hours[weekday];
    const day = element('th', { text: WEEKDAYS[weekday] });
    day.scope = 'row';
    return element('tr', {}, [day, element('td', { text: hours ? hours.map(clock).join(' to ') : 'Closed' })]);
  }));
  const topics = { 'First visit': 'first_visit', Paying: 'payment', Children: 'children', Cancelling: 'cancellations', Emergencies: 'emergencies' };
  byId('visit-info').append(...Object.entries(topics).flatMap(([title, topic]) => (
    [element('dt', { text: title }), element('dd', { text: INFO[topic] })]
  )));
}

setUpChat();
drawStatus();
setInterval(drawStatus, 60_000);
drawArch();
drawPrices();
drawVisit();
