# MAIA website: context for future agents

## Start here

- Repository: https://github.com/MIT-AI-Alignment/maia-website
- Canonical site: https://mitaialignment.org. The October 5 migration record verifies the Vercel cutover and matching-path legacy MIT redirects; refresh live state before reporting a new deployment.
- Stack: SvelteKit, TypeScript, Tailwind; Vercel output is `.vercel/output/`.
- Everyday edits: see `docs/website-editing-guide.md`. Hosting and rollback: see `docs/vercel-migration.md`. Vercel Git integration builds branch previews and auto-deploys main; do not equate a merge with verified live deployment. Never upload this output to Athena.
- Fetch current `origin/main` before editing; other maintainers work here. Preserve unrelated local changes and untracked files. Build the exact revision you intend to publish.

## Where content lives

| Content | Files |
| --- | --- |
| Application links, deadlines, banners, popups | `src/lib/config.ts` |
| Organizer profiles, emails, LinkedIns | `src/lib/people.ts`; `src/lib/organizerPhotos2026.json` can override photos |
| Events layout and undated planned events | `src/routes/events/+page.svelte` |
| Public calendar import | `src/routes/events/+page.server.ts`, `src/lib/server/calendar.ts` |
| Public RSVP metadata and verified link overrides | `src/lib/server/eventPages.ts`, `src/lib/eventSources.ts` |
| Semester programs, including AISF and partner programs | `src/lib/programHistory.ts` |
| Hermes Fellowship page (`/hermes/`): copy and mentor profiles | `src/lib/hermes.ts`; deadline and form link in `CONFIG.hermes` |
| Event photos, attendance, collections/categories | `src/lib/eventMedia.ts`, `eventAttendance.ts`, `eventCollections.ts`, `semesterTimeline.ts` |
| Member portal (`/portal/`): roles, rules for every change, example data | `src/lib/portal/` (`model.ts`, `actions.ts`, `store.ts`, `seed.ts`; sidebar projects in `projects.ts`; handbook text in `handbookText.ts`, refreshed by `scripts/portal-handbook.mjs` from the one handbook Google Doc, a tab per chapter (`CHAPTERS` in `handbook.ts`)), pages in `src/routes/portal/`. Server side in `src/lib/server/portal/` and `src/routes/portal/{api,auth}/`; schema in `supabase/migrations/`. See “Member portal” below |
| Local images and merch files | `static/images/`, `static/merch/` |

Both Events views read the **public** MAIA calendar configured in `config.ts` through 600-second Vercel ISR. Updates are request-triggered after expiration, without a rebuild. Errors must fail regeneration rather than overwrite the cache with empty content. Keep the private planning calendar private. Verify dates, links, and photos against current sources; do not invent missing details. Undated events can stay website-only with “Date TBD.” All-day calendar end dates are exclusive.

Daily Vercel cron requests also warm both Events views. Public Partiful/Luma links in the calendar URL or description supply optional summaries/photos; curated local media takes priority. Public-calendar titles, dates, and locations stay authoritative. Bound enrichment requests and preserve calendar/last-good metadata on event-page errors. Never import private RSVP data. Prefer adding missing public RSVP links to the calendar; use `eventSources.ts` only for verified overrides. Update this guide if cron paths or cache behavior changes.

Keep the compact event dates, Orientation/CPW groupings, and mobile layout. Store organizer photos locally so they do not depend on expiring links. Profiles without photos are currently hidden. Use verified contact details and distinguish partner-run programs from MAIA programs.

## Member portal

Without `PORTAL_DATABASE_URL` the portal is a browser-only demo with example data, and that is what production currently serves. With it set (copy `.env.example` to `.env.local`), the server holds the data in Postgres and enforces every permission: `actions.ts` is run by both browser and server, `src/lib/server/portal/view.ts` decides what each role is sent, and a new field in `model.ts` needs a column in a new migration.

Projects (`/portal/projects/`) are data, not code: people propose them, an exec approves, leads manage contributors and access, and everyone on one keeps its logbook with hours (`projects.ts`). The People page shows each person's involvement (`history.ts`): this term's worked out from the roster, earlier terms from `person.history`. A project opens on its Overview (description, Slack channel, Drive folder, links and the Overview notes; `overviewOf`), then its people with the leads' settings beneath (which list every page with who can see it, and add pages), the log-activity form and the stream of entries; its other pages are listed under it in the sidebar (`otherPages`). In the sidebar AISF is the fellow's own entry; facilitators and directors find the fellowship's pages (Sessions, Cohorts, People and so on) under the AISF facilitation project instead; `activity.ts` adds three hours for every AISF session held to whoever ran it, and a facilitator who cannot make a session says so on the session page so another can cover. Every project also has an Overview notes page, shown at the top of the project rather than as a page; notes are stored as Markdown and shown through `rich.ts`, which also converts formatted text pasted in. A project's leads can add pages of its own: notes, tables, forms whose answers collect in a table, and charts counted from either (`charts.ts`). A page can be marked for leads only; exec see every page. AISF ratings (Feedback, Insights) go only to whoever directs AISF. Forecasting questions come from members; the leaderboard in `brier.ts` ranks by skill against the other forecasters, not raw Brier score. Logbooks are readable by everyone with Projects; a restricted project's links and pages are not, and a project set to exec only is not listed for anyone else at all (`listsProject`). People ask to join a project; once on it they can mark themselves inactive, which keeps them on it with no reminders. Marking yourself inactive or active is noted in the project's activity. Slack channels are shown through `SlackLink.svelte`: a link (`slackUrl`) when the channel's id is known, the plain name otherwise. A project's settings take the channel's link from Slack, which supplies the id; the name comes from a channel the portal already knows or from Slack (`/portal/api/slack-channel/`, needs `SLACK_BOT_TOKEN`), and is asked for only when neither knows it. Each AISF cohort has two channels in `cohorts.channels` (its own and its facilitators'), set in the database: facilitators and AISF directors are sent both, a fellow only their own cohort's. A project's settings hold its Slack channel and Drive folder, and whenever someone is added to a project the server adds them to both (`src/lib/server/portal/access.ts`; needs `SLACK_BOT_TOKEN` and `GOOGLE_SERVICE_ACCOUNT_*`, does nothing without them, and never removes anyone). The Projects page has three views: the cards, Activity (hours by project and week, and every logbook entry) and Yours, one person's record (`history.ts`): roles, fellowship weeks, sessions run, projects and what they logged. `/portal/activity/?who=<id>` shows someone else's record to members and up; each person's own record is the History page (`/portal/history/`, `?who=<id>` for someone else's): a timeline by term of their fellowship, facilitating, member meetings, projects and earlier terms, each opening to its full history. The fellow role is labelled Fellow and is kept for good: a fellow who is not accepted as a member stays a fellow, with fellow-only socials, education events and meetings; membership is the higher bar. Fellows, like members, are active or inactive (`person.active`; an inactive fellow did not say at the start of the semester that they want to stay involved), shown purple or grey on the role badge with the meaning on hover (`standingNote`). Active members and up have a Member meetings page (`/portal/meetings/`, `meetings.ts`): the meetings coming, their own count against two a month from check-ins, and for organizers every active member's count. The count is shown, not enforced: who is active still comes from Airtable. `notices.ts` works out what is waiting on each person; it drives the Notifications page and sidebar counts and is what a mailer or Slack bot should send. Exec review membership applications at `/portal/membership/`; a fellow's facilitators see that fellow's application, its status and the AI-writing check under AISF facilitation (the Membership view) and give context (a percentile (top 10%, top 25%, top half, bottom half) among their own fellows who came to at least one session, on each of `CONTEXT_AXES`, and a note), never a vote, and are never sent exec's reviews. AISF applications are reviewed by the directors at `/portal/applications/`, listed under the AISF logistics project: `scripts/portal-refresh-apps.mjs` brings each application's answers, directors' stances, AI reviews and scores into `applications.detail`, and with `--files` copies résumés into `tmp/portal-files/` (`PORTAL_FILES_DIR`), which `/portal/api/file/` serves only to people allowed to read that application. Membership applications are synced from two Airtable tables (`PORTAL_MEMBER_APPLICATIONS`, and the newer base's Applications table in `PORTAL_OPS_APPLICATIONS`). Member applications show each reviewer the applicant's AISF attendance and standouts beside the answers; with `PANGRAM_API_KEY` set, `src/lib/server/portal/pangram.ts` sends each application's written answers to Pangram once and stores how much reads as AI-written. People on a project add events for it from the Events page (`events.ts`, `EventModal.svelte`); whoever added one, people on its project and exec can change it. A member meeting takes registration in the portal, split into sections (the office or a room on campus, each with optional seats and a waiting list in sign-up order); speaker events and socials link to their Luma or Partiful page instead. Events added here are not written to any Google Calendar. Nothing is sent yet: reminders by email, Slack or text need a mail service and a Slack bot.

The dashboard lists MAIA's Google Calendars the person's role may see (public, members, organizers, exec), each with an add-to-my-calendar link, and merges their events into the portal's; the private ones are set with `PORTAL_CALENDAR_*_ID` and `PORTAL_CALENDAR_*_ICS` (`src/lib/server/portal/calendars.ts`). The `_ICS` secret addresses must never be committed.

Local database: `supabase start` (ports 5532x, Studio at http://127.0.0.1:55323), then `node --experimental-strip-types scripts/portal-load.mjs --seed` for example data. `scripts/portal-import.mjs` builds real term data from exports kept under `tmp/`, which git ignores. `scripts/portal-refresh-people.mjs` then brings people up to date with the Ops Hub base's Memberships and Program History tables: missing members, who is active, inactive or an alum (`person.active`, `person.alum`; an alum is the People table's Type or MIT Affiliation), approval dates, earlier terms, and who is an organizer (the People table's Internal Role). An earlier AISF term keeps its cohort, how the records mark it and the sessions counted, shown on the person's History page; attendance in it goes only to that person and organizers. Summer 2026 facilitators are read off the cohort names. The weeks someone attended come from the Ops Hub's notes where it lists them, and for Spring and Summer 2026 from two optional files under `tmp/` (`airtable-s26-attendance.json`, `summer26-feedback.csv`). `--history` writes only history, `--alum` only who is an alum. Membership and roles come from Airtable, never from who is in a Slack channel. Never commit real member, fellow or applicant data, and never point a preview or production deployment at a database holding it without the exec board's say-so. Sign-in is a one-time emailed link to the address on the roster (`RESEND_API_KEY`, `PORTAL_MAIL_FROM`), followed by a six-month session; Google limited to `mit.edu` accounts is an optional second route (`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`); `PORTAL_DEV_LOGIN` signs in as anyone and only works on localhost. A phone number is optional; someone confirms theirs by typing back a texted code (`src/routes/portal/api/phone/`, `TWILIO_*`), and on localhost without Twilio the code is printed to the server log.

## Preview and check

Install dependencies with `npm ci` when needed, then:

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Run `node --experimental-strip-types --test scripts/*.test.mjs`, `node scripts/verify-built-site.mjs`, and `node scripts/verify-events-runtime.mjs` after building. The latter verifies both Events HTML/data success and failure responses; CDN cache retention still needs a Vercel preview check. Check desktop/mobile for layout changes, image loading, and link destinations. Restart the preview server after rebuilding if newly added assets return 404. Follow the user's current browser instructions; use Aside for browser tasks in this session and reuse existing tabs.

## Legacy Athena deployment (pre-migration revisions only)

The following instructions apply only to a reviewed adapter-static revision that emits build/. They must NOT be used with the Vercel branch. Athena now hosts legacy redirects; inspect `docs/vercel-migration.md` and the current redirect/backup state before any operational rollback.

Deploy when requested or already authorized in the current session. Use the signed-in maintainer's MIT Kerberos username, replacing `YOUR_KERB` below. Their account needs membership in `aialignment-www`. Never store passwords, tokens, or private Slack/email exports in this public repository.

1. Save the approved source revision, build it, and run the checks above. Recheck `origin/main` before publishing so another maintainer's update is not silently overwritten.
2. Open a terminal in the user's side panel and establish a reusable SSH connection:

   ```sh
   ssh -M -S /tmp/maia-athena-%C -o ControlPersist=10m -o ServerAliveInterval=30 YOUR_KERB@athena.dialup.mit.edu
   ```

   Complete MIT password/Duo login if needed. Leave this connection open. Use an existing working connection when available; verify it with `ssh -S /tmp/maia-athena-%C -O check YOUR_KERB@athena.dialup.mit.edu`. SSH sessions expire, so do not assume a previous session is still connected.
3. Ensure a recoverable backup of the current live files exists outside the public web directory. Upload the verified build from the local repository:

   ```sh
   rsync -rltvzc --delay-updates --omit-dir-times -e 'ssh -S /tmp/maia-athena-%C' build/ YOUR_KERB@athena.dialup.mit.edu:/mit/aialignment/www/
   ```

   Keep the trailing slash on `build/`. Avoid `--delete` unless removal has been deliberately reviewed. Build locally, not on the shared Athena host. The older `scripts/deploy-reviewed-main.sh` contains maintainer-specific paths and an account; do not run it unchanged for another maintainer.
4. Verify the changed **public URLs**, including image files, against the build. Use cache-busting URLs or hashes when needed. Only then report “deployed.” If login or upload is blocked, distinguish saved source, local preview, and live deployment clearly.

Keep these instructions brief and update them when the workflow changes; semester-specific facts belong in the content files above.

## AISF reading sources

For Fall 2026 and future AISF weeks, publish only **Recent Developments in AI** in the built-in reader. All other readings must link directly to their original sources; do not publish curated, condensed, rewritten, or transcribed copies on the website. Keep the weekly overview, source links, additional-reading lists, and existing packet links. Week 0 already links to original resources; do not alter archived Summer curricula as part of Fall changes.
