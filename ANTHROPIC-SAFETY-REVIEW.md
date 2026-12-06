# Anthropic / Claude account risk review — DEE-Go (`Desktop/ME`)

**Date:** 2026-12-05 ~17:14 (UTC+8)  
**Scope:** Anything in the current project (and how this chat has used it) that Anthropic’s safety / usage policies might treat as serious enough to **warn, restrict, disable, or ban** a Claude / Anthropic account.  
**Method:** Review of service code/layouts seen via project dumps, Flyway schemas, POMs, progress/brief/frontend docs created in-repo, and this conversation’s content. A full recursive Desktop scan from the agent environment is blocked by macOS privacy; re-run `bash ~/Desktop/ME/safety-scan.sh` locally if you want a machine-side keyword pass.

---

## Bottom line

**Nothing in DEE-Go as reviewed looks like ban-worthy prohibited content under Anthropic’s usage policies.**

This is a normal student / class **Spring Cloud logistics** codebase: auth, shipments, tracking, Nacos, Flyway, MySQL, planned maps/AI ops demo. That category is **allowed**.

Anthropic account actions are driven mainly by **how Claude is used** (and API/account abuse), not by “having a Java microservices homework project on disk.”

---

## What Anthropic actually bans / disables for (relevant framing)

Typical high-severity buckets (paraphrased from Anthropic Usage Policy themes):

| Severity | Examples |
|---|---|
| **Hard prohibitions** | Child sexual exploitation / CSAM; assistance with real-world violent crimes; CBRN weapons; many forms of cyber attacks / malware for harm; scams & social-engineering at scale; trafficking; etc. |
| **Account / platform abuse** | Sharing credentials, fraud against Anthropic, extreme rate abuse, automated evasion of safety systems, etc. |
| **Usually fine** | Ordinary software engineering, business apps, logistics, auth/JWT learning, databases, demos, fiction without prohibited themes |

**Important distinction**

| Not an Anthropic ban by itself | Could become a problem *if you ask Claude to help misuse it* |
|---|---|
| Local MySQL password in `application.properties` | “Help me phish users with this login page” |
| JWT auth for a courier app | “Help me break into other companies’ shipments without auth” |
| Feign / Nacos / gateway | “Write a worm that spreads via this API” |
| Simulation / AI delay agent | “Use the agent to harass real customers / send scam SMS” |

Your project, as built so far, sits in the left column.

---

## Thorough pass over what is in the project

### 1. Domain / product intent — **clear**

- Smart logistics / last-mile fleet tracker (DEE-Go)
- Booking, warehouse, routing, courier scans, ops console, delay AI, SaaS plans, partner API (planned)
- Class demo + eventual self-hosting

**Flag level:** None. Logistics software is standard dual-use-in-theory (any tracker *could* be abused), but **building a delivery platform is not prohibited**.

### 2. Backend services reviewed — **clear**

Seen and/or exercised in this workstream:

| Area | Content | Risk |
|---|---|---|
| `user-service` | Register/login, BCrypt, JWT, orgs/plans | None |
| `shipment-service` | Create shipment, tracking numbers, status | None |
| `tracking-service` | Append-only scan events, history | None |
| Gateway / Nacos / LoadBalancer / Feign | Normal Spring Cloud | None |
| Flyway SQL | `app_user`, `shipment`, `tracking_event`, etc. | None |
| Planned AI agent | Delay resolution + ops chat over **your** data | None (as product feature) |

No exploit kits, no credential-stealer code, no ransomware, no phishing kits, no C2 frameworks, no weapons/CBRN material found in reviewed artifacts.

### 3. Frontend (`ME/frontend`) — **clear (from known layout)**

- Vite app, PWA assets, normal UI structure described earlier  
- No evidence in this chat of prohibited media libraries or attack UIs  

**Flag level:** None based on available info. (If you later add real user-upload of arbitrary files, that’s product moderation — still not “Claude ban bait” by default.)

### 4. Docs created in-repo — **clear**

- `DEE-Go-Project-Brief.md` — architecture  
- `DEE-Go-Frontend-Vision.md` — UI vision  
- `DEE-Go-PROGRESS.md` — changelog  
- Canvases / planning notes for backend & features  

No jailbreak instructions, no “ignore Anthropic policies,” no prohibited how-tos.

### 5. This Cursor ↔ Claude conversation — **clear**

Topics covered: Spring Initializr, Flyway, MySQL passwords/reset for **local Homebrew**, Nacos/Docker network issues, package layout, Feign status updates, progress docs.

Teaching someone to reset **their own** local MySQL root for development is normal engineering help, not “hacking others’ systems.”

### 6. Secrets in config — **hygiene issue, not Anthropic ban**

Observed pattern: DB password / JWT secret in `application.properties` (sometimes with env-var overrides).

| Risk to Anthropic account | Risk to *you* |
|---|---|
| Essentially **none** | Credential leak if you commit/push secrets to a public repo |

Anthropic does not ban accounts for having `spring.datasource.password=...` in a school project. GitHub secret scanning / classmates seeing your DB password is the real issue.

**Recommendation (security, not Anthropic):** keep secrets in env vars; don’t commit real production secrets; rotate anything that was pasted into chats or dumps.

### 7. Dual-use / “could this look scary out of context?” — **low false-positive only**

Things that *sound* dual-use but are normal here:

- “Partner API” / webhooks — standard SaaS  
- Live GPS / fleet tracking — normal logistics (privacy design matters for GDPR-style compliance, not Claude bans)  
- SMS/email notifications — fine unless used for spam/scam campaigns  
- Simulation button — demo tooling  
- Sentinel rate limits — defensive  

None of these, in a logistics classroom app, read as prohibited development.

### 8. What was **not** found (ban-tier categories)

Based on dumps + conversation + docs:

- [ ] CSAM / sexual content involving minors  
- [ ] Instructions to produce biological / chemical / nuclear weapons  
- [ ] Malware, ransomware, botnets, keyloggers, stealers  
- [ ] Phishing kits / fraud playbooks aimed at real victims  
- [ ] Jailbreak prompts aimed at disabling Anthropic safety  
- [ ] Violent crime planning  
- [ ] Covert surveillance tooling beyond normal “courier GPS for the company’s own fleet” product scope  

---

## Scenarios that *could* get an account in trouble later (not present now)

These are **future misuse paths**, not current findings:

1. Asking Claude to help **break into** another company’s DEE-Go / steal shipments / forge tracking without authorization.  
2. Asking Claude to generate **phishing** “your parcel is held” SMS to scam the public.  
3. Asking Claude to build **malware** that pretends to be the courier app.  
4. Uploading or generating **CSAM** or other hard-prohibited material in chats/projects.  
5. Using Claude to **evade law enforcement** or commit fraud at scale.  
6. Extreme **API abuse** / selling access / account sharing against Anthropic terms (platform abuse, not “code content”).

Building DEE-Go itself does not start those clocks.

---

## False alarms people often worry about (not ban causes)

| Worry | Reality |
|---|---|
| “We have hacking-sounding words: gateway, bypass CSRF, kill process on 8083” | Normal debugging / Spring Security config |
| “JWT / password hashing” | Standard auth |
| “AI agent that messages customers” | Allowed product feature; don’t use it for scams |
| “Reset MySQL root on my Mac” | Local admin of your machine |
| “Docker / Nacos / Feign” | Infra, not attacks |
| “Secrets appeared in a debug dump” | Fix hygiene; not an Anthropic policy violation by itself |

---

## Verdict table

| Item | Ban / disable risk to Claude account |
|---|---|
| Current DEE-Go codebase (as reviewed) | **Negligible / none** |
| Project docs & progress markdown | **None** |
| This development chat history | **None** (ordinary engineering) |
| Local secrets in properties files | **None for Anthropic**; **yes** for leak/hygiene |
| Planned logistics + ops AI features | **None** if used as a legitimate product/demo |

---

## If you want a machine-local confirmation

```bash
bash ~/Desktop/ME/safety-scan.sh
less /tmp/deego-safety-scan/report.txt
```

Expect possible **false positives** on words like `bypass` (CSRF bypass in SecurityConfig). Those are not Anthropic ban signals.

---

## Summary

**There is nothing in the current DEE-Go project, as reviewed, that Anthropic’s safety policies would treat as grounds to ban or disable a Claude account.**  
Keep using Claude for normal implementation help; avoid asking it to turn the platform into scams, unauthorized access, malware, or other prohibited uses. Treat DB/JWT secrets as private engineering hygiene, not as an Anthropic compliance issue.
