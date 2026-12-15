# DEE-Go — Frontend Look & Idea (Plain English)

This note is for sharing with a teammate. It describes how the product should **feel** and what people **see**, based on the plans we’ve already agreed. It is not a pixel-perfect design spec. It is the story of the screens.

**Product:** DEE-Go  
**Who runs the fleet in the demo:** DEE-Go (sample data may use a fictional operator name such as Sahara Deliveries)  
**Who uses the website:** the organization owner, branch managers, staff, and couriers. A customer has no account. They look up a parcel and receive the label by email.  

---

## 1. The big idea

DEE-Go should feel like a calm control room for last-mile delivery, not a cluttered dashboard of random widgets.

When someone opens the app, they should quickly understand:

- where parcels are,
- which couriers are on the road,
- what is late or about to be late,
- and what the AI is suggesting when something goes wrong.

For a class presentation, one **Run Simulation** button should make the whole system visibly come to life so the presenter can talk over the screen instead of clicking ten different controls.

---

## 2. Who opens which door

The owner, a branch manager, staff, and couriers each get a screen that matches the job. A customer gets a public tracking page and no account.

### A. Customer — public tracking page

A customer does not register and does not log in. The parcel stores their name and email. They receive an email with the label, and a public page lets them look the order up.

They should be able to:

- open a tracking page for one parcel,
- see status, timeline, and ETA,
- receive delay mail when the branch sends it.

Booking, labels, and rescheduling are done by the branch that delivers the parcel. The booking screen asks whether the parcel is Ready or Held, with Ready already selected. Held asks for a short reason. That parcel stays off the courier's list until someone on the branch releases it. Arriving or sorting it at the dock does not release it. Depending on the **organization’s plan**, the owner’s console shows more or less power:

| Plan | What the owner’s console should feel like |
|---|---|
| **Small business** | Simple. Book one delivery, print a label, track a parcel. No clutter. |
| **Growing business** | Same basics, plus bulk create, invite staff, see reports, get automatic updates. |
| **Larger business** | Everything above, plus clear “API / connect your system” area so their own store or warehouse software can talk to DEE-Go. |

The limits to apply later, once payment exists: Small books, opens the label, and tracks. Growing also opens a branch, invites people, posts a day report, and sends customer email. Larger also registers a webhook. The console does not hide those tools yet.

The public tracking page does not show the fleet map, other companies’ parcels, or the re-route screen. That page is one shipment.

### B. Courier — Courier App (phone-friendly)

Every courier has an account. There is no name-only courier.

This is for drivers on the road. It should feel fast and thumb-friendly.

They need:

- log in and start a shift,
- see the parcels that are ready to pick up, then today’s stop list in the right order,
- scan barcodes at pickup and delivery,
- mark a stop done or failed,
- report a delay with one clear action (breakdown, traffic, and so on).

The courier app is not for reading weekly reports or approving AI plans. It is for **doing the route**.

### C. Operations manager — Operations Console (website)

This is the live control room.

Managers should see:

- fleet location and health,
- warehouse throughput and bottlenecks,
- SLA / on-time compliance,
- AI delay plans waiting for review,
- tools to manage couriers and vehicles.

This is also where the **map**, the **simulation**, and most of the **AI assistant** storytelling happen during a demo.

### D. Owner — same console, wider read

The owner registers the organization. That creates the main branch and its one team, and the owner manages that branch. The owner can read every branch and can manage any account in the organization. Writes on parcels, routes, warehouse work, and delays stay on the main branch. Creating a branch and inviting people are organization actions, so the owner can do those for any branch.

---

## 2a. Branches, teams, and accounts

An organization has branches. Each branch has one team.

- The main branch is managed by the owner. It does not have a separate manager.
- Every other branch has a manager. That manager manages the accounts on their own team.
- General staff manage parcels, routes, and couriers for their branch.
- Couriers have accounts and do the shift, the scan, and the delay report themselves.
- Staff, managers, and couriers join by an email invite. The invite already sets the name and the branch. The message contains a code that verifies the email and claims the account. The claim page will carry that code in the link once the frontend exists. Only an owner uses the public register. That form shows the Turnstile widget before the account is created, then asks for the code from the verification email.
- A parcel belongs to the branch that delivers it.

**Move someone.** The owner can move staff and managers between branches. Couriers are not moved one person at a time. When the person being moved is the manager, the screen asks for an active staff member on that same branch to become the new manager, and the move is saved only after that choice. A branch other than main cannot be left without a manager. A manager who arrives on main, or on a branch that already has a manager, becomes staff.

**Delete a branch.** The screen asks which outcome to apply to every seated account on that branch, including couriers: deactivate them, or move each one to another branch. Pending invites for that branch are cancelled. The main branch is not deleted from this screen. The branch they leave does not need a new manager, because that branch is removed.

**Who can see a branch.** The owner sees every branch in the organization. A manager sees their own branch. Staff and couriers do not open the branch list. The same split applies to the people on a branch: the owner can read every branch, and a manager can read only their own team.

**Deactivate someone.** The owner can turn off a staff or courier account on any branch. A manager can turn off a staff or courier account on their own branch. The account stays on the team and cannot sign in. The owner is not turned off. A manager is not turned off here; moving that manager asks for a replacement first. An open shift is left as it is.

**Activity.** The owner and a manager can open a log of what happened. Each line shows the time, the person, the action, and one short detail. The owner can switch branch, or see the whole organization. A manager's log is already limited to their own branch. Staff and couriers do not open this screen. A move writes one line on the branch the person left and one line on the branch they joined. The log does not show passwords, invite codes, or each GPS point.

---

## 3. Look and feel (in everyday words)

Aim for a product that looks intentional and easy to explain out loud:

- **One clear job per screen.** Booking feels like booking. Tracking feels like tracking. The console feels like operations. Don’t turn every page into a wall of cards and numbers.
- **Brand first on marketing / landing surfaces.** If there is a public or demo landing view, **DEE-Go** should be the main signal, not a tiny logo in the corner under a huge generic headline.
- **The operations console can be denser**, because managers need map + status + alerts together — but still avoid random “stat strips” and sticker-like badges that don’t help the story.
- **Maps are real content**, not decoration. Routes, stops, ETAs, and proposed changes should be readable while someone is presenting.
- **Motion with a purpose.** During simulation, parcels changing stage, couriers moving, and charts updating should help the audience follow the story. Avoid noisy animation everywhere else.
- **Keep the AI visible but not magical.** When the AI proposes a plan, show the steps: which parcels, what urgency, new ETAs, who might take them, draft customer messages, then **Approve**.

Technical note for builders: the repo already has a `frontend/` app. The original requirements mentioned Vue for portal/console and uni-app for courier; the living UI may consolidate in the existing frontend stack. The **ideas below stay the same** regardless of framework.

---

## 4. The map (delivery routes)

Managers (and the demo) need a map that shows:

- each courier’s **planned stops**,
- which **parcels** sit on that route,
- **estimated arrival times**,
- and, when a delay happens, the **proposed new route** next to or over the current one.

When things are normal, the map answers: “Who is going where, and when?”  
When something breaks, the map answers: “What does the AI want to change?”

After a manager approves a plan, the proposed line should become the live route, and affected parcels should show the new ETA.

---

## 5. One-button delivery simulation

For the class project, the console should include one obvious action:

### **Run Simulation**

Pressing it should start a presentation-friendly story using sample parcels, one warehouse, and a few couriers. No real drivers or live outside services are required for the demo to work.

As it runs, the audience should see useful things move:

- parcels advancing through delivery stages,
- couriers moving along routes on the map,
- dashboard bars, charts, and status counts changing,
- ETAs and alerts updating,
- a delivery problem appearing,
- the AI’s proposed response showing up for review.

**Important:** avoid making the presenter operate several separate simulation knobs. One button starts the story. The only natural later click is something real for the product, such as **Approve** on the AI plan.

---

## 6. AI delivery assistant (on screen)

When a delay is reported (in real use or in the simulation), the AI should not only “think in the backend.” The interface should show its work:

- which parcels are affected,
- how they are ranked by urgency / deadline,
- suggested updated ETAs,
- suggested courier assignments,
- a proposed new route (on the map),
- draft customer updates.

Then an operations manager can **review, adjust if needed, and approve**.

That approval moment is part of the product story: the AI helps; the human stays in charge for v1.

---

## 7. One AI search and chat bar

Near the top of the main interface (especially the operations console, and where it makes sense for customers), there should be **one** AI-powered search/chat bar.

People should be able to type everyday questions, for example:

- “Where is parcel SD-1042?”
- “How many deliveries are late today?”
- “Which courier has the most stops left?”
- “Summarize this week’s on-time delivery rate.”

The assistant answers using the system’s delivery and reporting data — and only what that user is allowed to see. A shipper only sees their own parcels. A manager can ask about the wider fleet.

### Two helper modes

**Guide me**  
Explain what to do and highlight the relevant buttons and fields while the user completes the task themselves.

**Prepare it for me**  
Turn a request into a draft: fill in the form, then ask the user to review and confirm before anything is submitted. If details are missing, ask first.

Example: “Register a box of candles for delivery.”  
The assistant gathers what it needs (recipient, address, time window, and so on), shows the completed form, and waits for confirm. Nothing is booked until the user says yes.

---

## 8. What the screens are for (simple map of the product)

### Customer Portal

- Home / my shipments list  
- Book a shipment  
- Label / print  
- Track one parcel (timeline + status + ETA)  
- Reschedule request  
- Account / plan / staff (more visible on Growing and Larger)  
- For Larger: API keys / connection help  

Optional: the AI bar for “where is my parcel?” and “prepare a booking for me.”

### Courier App

- Start shift  
- Today’s stops  
- Scan  
- Complete / fail stop  
- Report delay  

### Operations Console

- Live map + routes  
- Fleet and vehicle health  
- Warehouse / backlog view  
- SLA and charts  
- AI delay plans inbox (approve / reject)  
- Couriers and vehicles management  
- **Run Simulation** for demos  
- Top AI search/chat bar  

---

## 9. Data the UI depends on (plain English)

The screens only look smart if the backend stores useful facts. For the frontend story, that means we need to display things like:

- shipment status history,
- promised delivery window vs actual arrival,
- route and stop progress,
- delays and reasons,
- courier and vehicle activity,
- warehouse sorting / backlog,
- AI plans and draft messages.

For the class project, **sample data is fine**. The point is that charts, map, chat, and simulation all read from the same kind of information so the demo feels connected.

---

## 10. How a demo should feel (script in words)

1. Open the operations console. Counts are quiet or empty.  
2. Press **Run Simulation**.  
3. Parcels appear and move through booking → warehouse → out for delivery.  
4. The map draws routes; couriers start moving; charts wake up.  
5. A problem hits one vehicle. An alert appears.  
6. The AI panel fills with ranked parcels, new ETAs, a proposed route, and draft customer messages.  
7. Presenter explains the plan, then clicks **Approve**.  
8. The map updates to the new route; ETAs change; notifications are recorded.  

Meanwhile, you can optionally show:

- a customer tracking page for one parcel,
- the chat bar answering “how many are late today?”,
- a Growing/Larger plan screen that hints at bulk tools or API access.

---

## 11. What we are not trying to look like (v1)

- A payments checkout product  
- An international multi-country shipper network  
- A wall of disconnected demo buttons  
- An AI that silently changes routes with no human approval  
- Partner users seeing every driver’s raw GPS and every other company’s volume  

---

## 12. One-sentence summary for a teammate

**DEE-Go’s frontend is three role-based apps — customer portal, courier app, and operations console — with a live map, a single Run Simulation button for demos, a visible AI delay plan that managers approve, and one top AI chat bar that can answer questions, guide the user, or prepare forms for confirmation.**

---

*Share this with your partner alongside `DEE-Go-Project-Brief.md` (architecture and backend). This file is about look, flow, and product idea only.*
