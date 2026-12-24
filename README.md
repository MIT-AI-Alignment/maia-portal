# MAIA portal

The member portal of [MIT AI Alignment](https://mitaialignment.org/), at
[portal.mitaialignment.org](https://portal.mitaialignment.org/). It is built with
SvelteKit, TypeScript and Tailwind CSS, and Vercel deploys every push to `main`.

The public website is a separate repository,
[maia-website](https://github.com/MIT-AI-Alignment/maia-website).
[AGENTS.md](AGENTS.md) explains how the portal works.

## Local development

Use Node 22.18+ or Node 24 and the checked-in npm lockfile.

```sh
npm ci
npm run dev
```

Open `/portal/`. Without a database it runs on example data.

## Check a change

```sh
npm run build
node scripts/verify-built-site.mjs
npm run check
node --experimental-strip-types --test scripts/*.test.mjs
```
