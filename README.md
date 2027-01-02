# AI dental front desk

**Live site:** https://ai-dental-front-desk.onrender.com (free hosting, so the first visit can take a minute to wake up)

[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz.svg)](https://stackblitz.com/github/workflowsbymo/ai-dental-front-desk?file=public%2Fchat-policy.js)

A dental clinic website whose chat gives prices, finds open times and takes appointment requests at any hour. It is built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect), so a visitor can get a few free answers from TensorPass when they are available, and after that the chat runs on the visitor's own AI account. The clinic holds no AI key and pays nothing per answer.

![The chat shows the appointment request and waits for the visitor to approve it](docs/approval.png)

Bright Smile Dental is a fictional clinic. Its prices, address and phone number are made up.

## The problem

People look for a dentist when something hurts, often after reception has closed. They want three things: a price, a time, and a way to ask for it. A contact form gives them none of these until someone calls back.

A clinic could add a chatbot, but then it pays for every message, and a bot that guesses a price or gives medical advice causes more trouble than it solves.

## What it does

1. The visitor asks in their own words, such as "My tooth hurts. What is the earliest visit?"
2. The AI looks up services, prices, policies or open times through the clinic's tools.
3. The visitor picks a time and gives a name and phone number.
4. The chat shows exactly what will be sent. Nothing leaves until the visitor clicks **Approve**.
5. The clinic's webhook receives the request, and reception confirms by phone.

![The card for a sent request](docs/requested.png)

## Run it

**In the browser:** open it in [StackBlitz](https://stackblitz.com/github/workflowsbymo/ai-dental-front-desk?file=public%2Fchat-policy.js), wait a minute or two for it to install, then open the preview in its own tab so AI Wallet can reach it.

**On your computer**, with Node.js 22.13 or later:

```bash
npm install
npm start
```

The site is at http://localhost:7107. To chat, connect an account with [AI Wallet](https://chromewebstore.google.com/detail/ai-wallet/gkmgamdkmlidbjfmheeghkcjdofdafge) or sign in with OpenRouter.

## How it works

```mermaid
flowchart LR
    V[Visitor] --> C["AI Connect chat<br/>on the page"]
    C <--> A["Visitor's own<br/>AI account"]
    C -->|reads| M["Clinic MCP server<br/>/api/mcp"]
    C -->|after Approve| M
    M --> D["Prices, hours, diary"]
    M --> W["Webhook: n8n, Zapier,<br/>Make or the clinic's system"]
```

| Tool | What it does | Changes anything? |
| --- | --- | --- |
| `list_services` | Every service with its starting price and length | No |
| `get_clinic_info` | Hours, location, payment, first visit, children, cancellations, emergencies | No |
| `find_open_slots` | Open times for a service, by day and part of day | No |
| `request_appointment` | Sends one request to reception | Yes, after the visitor approves |

The page and the tools read the same file, [`public/clinic-data.js`](public/clinic-data.js), so the price list and the chat cannot disagree.

## Decisions that matter for a clinic

- **Code decides, the AI talks.** Opening hours, holidays, appointment length and double bookings are checked in code. A time the AI made up is refused.
- **A request is not a booking.** Every result says it is unconfirmed, and the chat repeats that.
- **No medical advice.** The instructions rule out diagnoses, medicines and doses. Trouble breathing or swallowing, heavy bleeding or spreading swelling gets "call 112 or go to hospital" before anything else.
- **One click sends one request.** Browsers can send the same call twice. AI Connect gives each approved call a key, and the server answers both copies with one request.
- **A failed delivery is not hidden.** If the webhook is down, the time is released and the visitor is told that nothing was booked.
- **Limits that suit mobile networks.** Many visitors can share one mobile address, so reading allows 240 requests a minute per address, and appointment requests have their own limit of 20 in 10 minutes.
- **Little personal data.** The server stores no name or phone number. It passes them to the webhook and keeps only the held time, for 30 minutes.

## Tests

```bash
npm test
```

| Check | Result |
| --- | --- |
| Unit and server tests in this repo | 23 of 23 pass |
| AI Connect's pen test, guards (`--unit`) | 103 of 103 pass |
| AI Connect's pen test, live server (`--mcp`), before I raised the reading limit to 240 | 54 of 54 pass |
| AI Connect's tool design check (`mcp-check`) | 0 findings, 5 of 5 calls as expected |
| Chat, approval, decline and phone layout in Chrome, with a scripted stand-in for the AI | Pass |

I also ran seven conversations with a real model, Claude Haiku, against the live tools, outside the browser. It sent an emergency to 112, refused to suggest a dose, refused to invent a patient's name, noticed that the next day was a public holiday, and completed a booking request. Asked about dental implants and HMO cover, it first gave a vague answer, so I put the service names in its instructions and added an insurance policy.

The screenshots use the scripted stand-in, which is why the chat says "Test model".

## Use it for a real clinic

1. Put the clinic's services, prices, hours and policies in [`public/clinic-data.js`](public/clinic-data.js).
2. Replace `takenInDiary` in [`lib/schedule.mjs`](lib/schedule.mjs) with a lookup in the clinic's booking system. The demo diary is made up.
3. Set `BOOKING_WEBHOOK_URL` to an https webhook. Without it, the app runs as a demo and sends nothing.
4. Create a site key with `npx @tensorpass/aiconnect site-key <domain>` and put it in [`public/site-config.js`](public/site-config.js). It turns on free answers for visitors who have no AI account.
5. Deploy it. `server.mjs` runs on any Node host, and `api/` with `vercel.json` is laid out for Vercel.

## Known limits

- Held times live in one server's memory. Several servers, or a serverless host, need a shared store such as Redis.
- I have not deployed the Vercel layout yet.
- The approval card shows field names such as `first_visit` as they are.

## Licence

Apache License 2.0. [`lib/rateLimit.mjs`](lib/rateLimit.mjs) comes from the AI Connect repository, under the same licence.
