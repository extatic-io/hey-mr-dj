# Hey Mr. DJ

A static Astro 7.5.1 website for a fictional traveling DJ and emcee. The four public pages are prerendered from Extatic content. Cloudflare Workers Static Assets serves the output.

## Extatic

Use the [Extatic MCP server](https://app.extatic.io/mcp) with a write-enabled token. With `EXTATIC_TOKEN` available in the shell, run `npm run seed` to create the `hey-mr-dj` app and seed its collections. The command prints the Client API base URL and adds missing sample entries without replacing ones that already exist.

- **Pages** holds one entry each for `home`, `services`, `about`, and `contact`. Keep those slugs when editing copy and metadata.
- **Services** holds the service cards. Their position determines the display order.
- **Site settings** holds a single entry containing shared copy, the contact address, and the hero image description.

The sample content is set to Public read access. If you change the collections to Server only, store the app's secret server key as the build secret `EXTATIC_SECRET_KEY`. Keep the MCP token, Extatic server key, and deploy hook URL out of Git and browser code. The example contact address uses the reserved `.example` domain.

## Local build

Copy `.env.example` to `.env`, set `EXTATIC_API` to the real Client API base URL, then run `npm ci` and `npm run build`. Use `npm run dev` for development and `npm run preview` to preview the built site. The build stops if required content is unavailable.

## Cloudflare Workers Free

Connect the public GitHub repository to the `hey-mr-dj` Worker in Workers Builds with `main` as the production branch. Configure `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Set the build variables `EXTATIC_API` and `SITE_URL`. Use the public Worker origin for `SITE_URL` so canonical links, Open Graph URLs, and the sitemap point to production. Wrangler serves the `dist` directory with static assets and a custom 404.

Create a Workers Deploy Hook for `main`. With its URL in the local `CLOUDFLARE_DEPLOY_HOOK_URL` environment variable and the MCP token in `EXTATIC_TOKEN`, run `npm run configure:hook`. This configures an encrypted destination for item create, update, and delete events, plus a **Deploy site** button for app owners and admins. Verify both paths by checking Extatic delivery history and Cloudflare's production build history.

The Google Tag Manager snippet locations are marked in `src/layouts/Site.astro`. The event photograph is an original generated design asset.
