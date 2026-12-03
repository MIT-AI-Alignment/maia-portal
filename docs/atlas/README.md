# Atlas: setting up the Slack app

Atlas is MAIA's reminder bot. The portal decides what is due (`src/lib/portal/atlas.ts`) and sends
each person one Slack direct message per run (`src/lib/server/portal/atlas.ts`). This is the Slack side.

1. Go to https://api.slack.com/apps, choose **Create New App**, then **From a manifest**, pick the MAIA
   workspace, and paste `slack-app-manifest.json` from this folder. It asks only for `chat:write`
   (send messages as Atlas), `users:read` and `users:read.email` (find each person's Slack account by
   the email the portal has for them). Atlas cannot read any channel or message.
2. Under **Basic Information**, upload an app icon (see the image prompts in the website redesign notes).
3. **Install to Workspace**. A workspace admin may need to approve it.
4. Copy the **Bot User OAuth Token** (starts `xoxb-`) into `.env.local` as `ATLAS_SLACK_TOKEN`, and later
   into the Vercel project's environment. Never commit it.
5. Check a run without sending: sign in to the portal as an exec and open `/portal/api/atlas`.
6. Turn sending on only when that list looks right: set `ATLAS_SEND=true` and a long random `CRON_SECRET`
   in Vercel. Vercel's scheduled job (`vercel.json`, every hour at :05) calls `/portal/api/atlas` with
   that secret. Hourly jobs need a Vercel Pro plan; on the free plan, change the schedule to daily.

The first run with sending on sends everything already due (people's open to-dos), once each.
