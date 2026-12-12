<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/3c025d80-1626-4441-92d0-b8de70aa414f

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`
3. Open **Settings** inside the app to add your own Google Gemini API key (optional — all breadboard, IC, switch, LED, and truth table features work without a key).

## Deploy

Silicore Lab is a 100% static, client-only Next.js app (`output: 'export'`). No server or environment variables are needed.

- **Vercel:** Push to GitHub and import the repository in Vercel (Framework Preset: **Next.js**, no environment variables required). Security headers are configured in `vercel.json`.
- **Cloudflare Pages / Workers Static Assets:** Push to GitHub and connect the repository with Build command `npm run build` and Build output directory `out` (or deploy with `wrangler deploy` using `wrangler.jsonc`). Security headers are configured in `public/_headers`.

### If Vercel limits are hit

Vercel Hobby includes 100 GB Fast Data Transfer and 1M CDN requests per month. Keep your domain's DNS on **Cloudflare** (DNS-only or proxied) so you can fail over in minutes without code changes:

1. **Monitor Vercel Usage Tab:** Set personal alerts at **70%** (70 GB / 700k requests) and **90%** (90 GB / 900k requests).
   - At **70%**: Verify `sw.js` and `/_next/static/*` immutable caching are active; enable Cloudflare caching in front if needed.
   - At **90%**: Deploy `out/` to Cloudflare (`npx wrangler deploy` using `wrangler.jsonc` or Cloudflare Pages), verify the Cloudflare preview URL, and flip the Cloudflare DNS `CNAME`/`A` record from Vercel to Cloudflare.
2. **Verify & Flip Back:** Confirm `https://yourdomain.com` serves `sw.js`, `/version.json`, and `/_next/static/*` cleanly; flip DNS back to Vercel after the monthly billing cycle resets.
3. **Vercel Firewall Checklist:**
   - Enable **Attack Challenge Mode** if experiencing bot/scraper spikes.
   - Add WAF rate-limiting rules for burst requests to `/`.
   - Block abusive User-Agents / ASNs if non-browser traffic consumes Fast Data Transfer.
