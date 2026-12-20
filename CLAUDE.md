# CLAUDE.md: DSRRS fork of MatchReadyTX

## Who this is for

This repo is the **Deep South Rugby Referee Society (DSRRS)** copy of MatchReadyTX, an open-source (MIT) referee scheduling PWA built by Justin X. Hale for the Lonestar Group in Texas. Upstream: `github.com/JustinXHale/matchReadyTX`.

**DSRRS** is a small, volunteer-led nonprofit referee society. It has roughly 10–25 referees covering **Louisiana, Mississippi, Alabama, and the Florida Panhandle**. It operates within USA Rugby (national) and True South Rugby Union (territorial). It serves men's and women's club 15s and 7s, plus youth and high school rugby. It does **not** handle NCR collegiate assignments.

The maintainer is the DSRRS Secretary, acting as volunteer technical admin. He is an engineer but **new to software development**:
- Explain commands in plain language.
- Prefer small, reviewable changes.
- Ask before anything destructive or hard to undo.
- He works on **Windows (PowerShell / VS Code)**. Give Windows commands.

## Goals

1. **Pilot in spring 2027** with 3–5 clubs. Full roll-out for fall 2027 if the executive committee approves.
2. **Replace email-based referee requests** with one official channel. Only referees assigned through the DSRRS Assignments Officer are covered by society insurance.
3. **Shift fixture confirmation to clubs.** Home and away clubs confirm before a crew is assigned.
4. **Support referee development.** Use the level-based grading system (Level 6 / C1+ to Level 10 / C4) through coaching reports, coach feedback, and Insights.
5. **Stay close to upstream** so Justin's updates can be pulled in. Keep DSRRS changes mostly to configuration, and avoid deep code rewrites.

## DSRRS configuration (differs from Texas defaults)

- **Org ID:** `dsrrs` (upstream default is `lonestar`)
- **Promotions strip:** off (`VITE_PROMOTIONS_ENABLED=false`)
- **Competitions:** True South men's/women's competitions replace "Lonestar Men/Women"
- **Travel rule:** Gulf South cities (New Orleans, Baton Rouge, Mobile, Pensacola, etc.) replace the Dallas/Houston/Austin/San Antonio rule
- **Timezone:** America/Chicago (same as upstream)
- **Fees (effective Jan 1, 2026):** Center $130, AR $35, **$200 maximum per team**, plus mileage reimbursement for long trips
- **Payment model (pilot):** clubs pay referees directly. The Finance role is hidden (`VITE_FINANCE_ENABLED=false`). The app never moves money.
- **Judicial module:** off for the pilot (`VITE_JUDICIAL_ENABLED=false` hides the role). Discipline belongs to True South.
- **Assistant referees:** appointed only for heavyweight games, championship games, or recreational courses
- **Report retention:** match and card reports are kept 3 seasons, then deleted (promised in the DSRRS privacy policy). The app has **no automatic purge** for reports, so this is a manual off-season task unless one is built.
- **Card reports** go to the commissioner of the league the match was in. No data is shared with True South or USA Rugby.
- **Under-18 referees:** likely some. The privacy policy allows ages 13–17 with written parent/guardian consent, collected by DSRRS at society registration. The app itself has **no age check or consent step**, so consent is tracked outside the app.

## Environments and safety rules

- **Never deploy to `matchreadytx`** (Justin's production project). Check `firebase use` before any `firebase deploy`.
- Testing uses a separate Firebase project (e.g. `dsrrs-matchready-test`). Production will be a society-owned project.
- **Never commit secrets:**
  - `.env.local`
  - service-account JSON
  - files in `keys/`
  - Resend keys
  - webhook secrets

  Function secrets live in Firebase Secret Manager.
- All accounts (Firebase, GitHub, Google Sheet, Resend) should be **society-owned**, not personal.
- Deploy midweek or off-season, **never on a match weekend**.

## Key docs in this repo

- `README.md`: setup, demo path, deploy steps
- `docs/SHEET_SYNC.md`: Google Sheet contract (`Schedule` tab columns) and service account setup
- `docs/EMAIL.md`: Resend email setup
- `docs/PRD.md`, `docs/IMPLEMENTATION_SPEC.md`: product and technical spec

## Current status (Dec 18, 2026)

Work is on branch `dsrrs/rebrand`, pushed to `origin` = github.com/morsvolvens/matchReadyDS (the Secretary's own fork). Not merged into `main`. First live testing with two testers: Saturday Dec 19, 2026.

### Done
- **Branding via env vars** (`src/config/brand.ts`, defaults keep upstream behavior): `VITE_APP_NAME=matchReadyDS`, `VITE_PUBLIC_CONTACT_EMAIL`, `VITE_BRAND_ICON_DIR=/brand/dsrrs`. Icons in `public/brand/dsrrs/` are the magnolia logo (flower on navy for installed-app icons; `wordmark.png` = flower + name). `IS_DSRRS` (from `VITE_DEFAULT_ORG_ID=dsrrs`) switches in DSRRS text for the privacy policy, About page and sign-in "about" section.
- **Privacy policy:** DSRRS draft in `src/features/public/privacyPolicyContent.dsrrs.ts`, still marked "DRAFT: not yet adopted" pending Executive Committee approval.
- **Venue address optional** on fixture requests (only venue name required), in the form, `demoStore` and `approveFixtureRequest`.
- **Test Firebase project `dsrrs-matchready-test`:** `.firebaserc` points only here. Firestore (us-central1) + rules/indexes deployed, Google sign-in on, Blaze plan. The Secretary's account has `official`, `teamAdmin`, `cmo` and `assigner` roles in `orgs/dsrrs/members`.
- **Hosting:** live at https://dsrrs-matchready-test.web.app (deployed Dec 17). `.env.production.local` (gitignored, used only by `npm run build`) sets `VITE_DEMO_MODE=false` and `VITE_APP_ORIGIN` to that URL. Redeploy with `npm run build` then `npx firebase deploy --only hosting`.
- **Sheet sync works:** test sheet "DSRRS matchReadyDS Schedule (test)" (tabs Schedule, Contacts, Locations, How to use; warn-only data validation). Service account `sheet-sync@dsrrs-matchready-test.iam.gserviceaccount.com` has Editor access; its key is the `GOOGLE_SERVICE_ACCOUNT_JSON` secret.
- **Deployed functions (18, last deploy Dec 20 with rules + hosting):** approveFixtureRequest, confirmMatchChange, createMatch, matchSelfService, notifyFixtureRequestCreated, notifyMatchChangeCallable, notifyMatchesReleasedCallable, notifyUser, processOutboundMail, proposalWriteback, reviewTeamLinkRequest, sendTestEmail, sheetPoll, submitTeamLinkRequests, syncSheet, syncSubmittedMatchScore (first deployed Dec 19 4:35 PM CT, after that day's test report), updateMatchSchedule, weeklyAssignmentsReport. Not deployed: weeklyAssignmentsEmailCallable (branch `dsrrs/weekly-email-send`, not merged), sheetWebhook, card-report reopen/unlock, deleteOrgMemberAccount, matchCalendar functions and others. `FIXTURE_REQUEST_NOTIFY_EMAILS` (society inbox) is set in `functions/.env.dsrrs-matchready-test`.
- **Email works end to end:** Resend, sending from `matchReadyDS <matchready@mail.dsrrs.org>`. `RESEND_API_KEY` is a real secret in Secret Manager.
- **Domain dsrrs.org** (bought Nov 2026, DNS at Cloudflare). `mail.dsrrs.org` is verified in Resend (DKIM/SPF records grey-cloud; leave them alone). `dsrrs.org` redirects (301) to `www.dsrrs.org` via a Cloudflare redirect rule plus a proxied placeholder `A @ 192.0.2.1`; keep that record.
- **Functions params:** `functions/.env.dsrrs-matchready-test` (gitignored, local only) sets `DEFAULT_ORG_ID=dsrrs`, `APP_ORIGIN=https://dsrrs-matchready-test.web.app`, `RESEND_FROM_EMAIL`, `APP_NAME` (used in function emails), and empty `MATCH_CALENDAR_*`. Changing a param means redeploying the functions that read it.
- **Website docs (Claude Docs):** testing plan, Team Admin guide, Referee guide, and "About matchReadyDS" (copy of the in-app Info → Overview). The guides still contain a "[matchReadyDS link]" placeholder.

- **Google sign-in on the hosted site works** (confirmed Dec 18). The OAuth web client ("Web client (auto created by Google Service)" in Google Cloud → APIs & Services → Credentials) has origin `https://dsrrs-matchready-test.web.app` and redirect URI `https://dsrrs-matchready-test.web.app/__/auth/handler`.
- **Weekly assignments email** (`functions/src/weeklyAssignments.ts`, deployed as `weeklyAssignmentsReport`): Mondays 8 AM Central, emails the upcoming weekend's games and referees plus the next 6 weeks. Recipients and wording live in the sheet's **Weekly email** tab (`enabled`, `to`, `bcc`, `reply_to`, `intro`, reminders, fees, sign-off). `to` is currently the Secretary's address for testing; switch to the society inbox and add Bcc rows before the pilot. Test with Cloud Scheduler → `firebase-schedule-weeklyAssignmentsReport-us-central1` → Force run.
- **Upstream sync:** remote `upstream` = github.com/JustinXHale/matchReadyTX. Check with `git fetch upstream`. Merged through 527f4f7 (Nov 15, coaching-report 1–5 scale fix) on Dec 18.
- **App name everywhere:** app screens, calendar files and emails use `APP_NAME` (MatchReadyTX remains only in the intentional credits on About and the privacy policy).
- **Release workflow:** release drafts by date range (whole days, org timezone) or from a draft game's page; released games email the clubs' Team Admins (`notifyMatchesReleasedCallable`).
- **Team Admins:** set from the team page (search a user, assign/remove) or the member page (club search box, no club limit).
- **DSRRS feature switches** (all default on for upstream):
  - `VITE_FINANCE_ENABLED=false` and `VITE_JUDICIAL_ENABLED=false` (in `.env.local` and `.env.production.local`) hide the Finance and Judicial roles; their pages redirect to About.
  - `SHOW_MATCH_TIER` and `SHOW_TRAVEL_SUPPORT` in `src/config/brand.ts` are off when `IS_DSRRS`: no Tier chips, labels or filters, and no flight/lodging boxes, Travel line or tags. Saved `level`, `flightProvided` and `housingProvided` values are untouched.
- **Simplified forms (Dec 18):** Request a fixture (Team Admin) and Add a match (Scheduler) pick a competition from the synced schedule plus "Other…", use search chips for clubs, and drop Level, Gender and travel boxes (level and gender come from the competition name, e.g. "True South Womens - D2").
- **Crew defaults per competition:** Schedule → Crew defaults sets roles per competition (key `competition:<name>` in `orgs/dsrrs.defaultCrewByLevel`) or "All competitions" (`*`). Anything unset falls back to MO only for DSRRS.
- **Texas leftovers fixed (Dec 18):**
  - Card reports offer True South Rugby Union / Louisiana Rugby (High School) / Other (pre-filled from the competition) instead of Texas unions.
  - The old "Lonestar Men" competitions on saved games were replaced by the Dec 18 club-code sync; none remain.
  - Compliance-hold messages name DSRRS and the assigner, with the society inbox as contact.
  - A blank competition now becomes "Men (no competition)" / "Women (no competition)" instead of "Lonestar Men/Women".
- **Club codes in the sheet (Dec 18):** Locations has one row per club per competition (rows 15+) with a 2–3 letter code (BR, NOL, JES, …); Schedule `home_team` / `away_team` hold the codes and their dropdown lists Locations `A15:A`. Teams show as "(BR) Baton Rouge". The "How to use" tab explains this.

### Not done yet
- **Card report form not seen live:** it only opens after kickoff. Its league choices (`CARD_REPORT_UNIONS` in `src/domain/reports.ts`) are True South Rugby Union (club), Louisiana Rugby (High School Varsity/JV) and Other; add a league there if clubs from another one join.
- **Sign in with Apple** button shows but Apple sign-in is not set up; tapping it errors. Testers should use Google.
- **Custom domain** (e.g. `app.dsrrs.org`) not set up. If added: Firebase Hosting custom domain, Cloudflare DNS (grey cloud), OAuth origin + redirect URI, and update `APP_ORIGIN` / `VITE_APP_ORIGIN`.
- **Competitions:** forms now take their list from the synced schedule. The org list (`competitions` on `orgs/dsrrs`, no in-app editor) still falls back to the Lonestar defaults, but no screen shows it today (`competitionsForUser` is unused). Set it in Firestore once the True South names are final.
- **Fees:** enter in Scheduler → Schedule → Crew defaults. Check whether the app supports the $200-per-team maximum.
- **Contacts** in the sheet have club names but no emails yet; add them for the 3–5 pilot clubs. Club Locations rows have no home-field addresses yet.
- **`AERODATABOX_API_KEY`** is still a placeholder secret.
- **Sheet webhook** (auto-sync on edit) not set up; `SHEET_WEBHOOK_SECRET` exists but the Apps Script and `sheetWebhook` function are not deployed. Sync with the Upload button or the daily `sheetPoll`.
- **Texas travel rule:** the Dallas/Houston city list in `territory.ts` is only used in demo mode; the live app reads cities from the sheet. A Gulf South travel rule is still to be decided.
- **Ownership:** Firebase project, test sheet, GitHub repo, domain and Resend are under personal accounts. Add deepsouthrugbyreferees@gmail.com as owner before the pilot.

### Gotchas found
- The README's "Scheduler → Org" screen no longer exists: fees are under Schedule → Crew defaults, Sheet ID/sync under Upload.
- `firebase deploy --only functions:…` still requires **every** secret and param the codebase defines, even for functions not being deployed.
- A kickoff typed as `1100` (no colon) syncs as midnight. Use `11:00 AM`.
- The local dev server stops whenever the Claude desktop app restarts; run `npm run dev` from VS Code's terminal to keep it up.
- Run only **one** `npm run dev` at a time; two at once coincided with the Secretary losing the `assigner` role (re-added in the console).
- On `*.web.app` the app uses that host as the Firebase auth domain (`resolveAuthDomain` in `src/services/firebase.ts`), so every new hosted address needs its own OAuth origin + redirect URI.
- `VITE_DEMO_MODE` defaults to **on** when unset; production builds must set it to `false`.
- In PowerShell, `git push` output shows in red as an "error" even when it succeeds; check the last line.
- `firestore.rules` hard-codes the org in `defaultOrgId()` (rules can't read env vars). DSRRS changed it from `'lonestar'` to `'dsrrs'` on Dec 18; with the wrong value, schedulers get "Missing or insufficient permissions" saving members and members can't see each other's profiles. Re-check this line after every upstream merge; deploy rules with `npx firebase deploy --only firestore:rules`.
- Old upstream team IDs (`t_…_lonestar_…`, `t_krewe_mo`) can linger on accounts and show as raw-ID chips on the member page; remove them with ×.
- A team's ID is its **club code + competition**. Changing a code or a competition makes a new team; the next sync moves games and Team Admin links to it (by code, or by name + competition). Add the Locations row before using a new code in the Schedule.
- A club code must not match a venue code in Locations (that's why PCB the club is `PC`; `PCB` is its venue).
- The installed app (PWA) keeps a cached copy: after a deploy, users may see the old version until they reload once or twice (or close and reopen the app).
- Final scores reach the scheduler only through the `syncSubmittedMatchScore` Firestore trigger (it copies the MO report's score onto the match). The referee's own device shows the score right away, so a missing trigger looks like "the referee sees it, the scheduler doesn't" (Dec 19 bug). Sheet sync (Upload or daily `sheetPoll`) also fills in any missing scores for games already played. Sheet sync never clears scores, but changing a row's `match_id` deletes and recreates the match.
- `npm run backfill:match-scores` (in `functions/`) needs `GCLOUD_PROJECT` set; it no longer falls back to `matchreadytx`.
- Home address is optional for DSRRS (`REQUIRE_HOME_ADDRESS` in `src/config/brand.ts`). `firestore.rules` no longer requires address fields for Referee/CMO profiles; keep that after upstream merges and redeploy rules when it changes.
- New fixture requests email every scheduler (assigner) plus `FIXTURE_REQUEST_NOTIFY_EMAILS` (comma-separated, e.g. the society inbox; set it in `functions/.env.<project>`, not in the repo) via the `notifyFixtureRequestCreated` trigger, which needs deploying.
- Email + password sign-in (`SHOW_EMAIL_PASSWORD_SIGNIN`, on for DSRRS) needs **Email/Password** enabled in Firebase Console → Authentication → Sign-in method. Password accounts must click the verification link before the app lets them in, and are never auto-approved as Team Admin until verified (`submitTeamLinkRequests`, redeploy it).
