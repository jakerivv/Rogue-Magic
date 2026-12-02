# Rogue Magic

A seed-based Rogue Magic plane generator. Each seed recreates the same map, encounter sequence, and guaranteed special routes.

## Run locally

Install Node.js 20.19+ or 22.12+, then run:

```powershell
npm install
npm run dev
```

Use `npm run build` to create the production `dist` folder.

## Deploy

Push the repository root to GitHub and import it into Cloudflare Pages or Workers. Use these settings:

- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: leave blank

The active app is the repository root. Do not set Cloudflare's root directory to the older `rogue-magic-webapp` subfolder.
