# BabaData — Cloudflare Pages deployment

This is the Vite/React source project, not a prebuilt `dist` upload.

## Deploy using Cloudflare Pages with Git integration
1. Extract this ZIP on a computer, or upload the extracted files to a new GitHub repository.
2. In Cloudflare, open Workers & Pages → Create application → Pages → Connect to Git.
3. Select the repository containing `package.json` at its root.
4. Set the build command to `npm run build`.
5. Set the build output directory to `dist`.
6. Deploy. Confirm that the deployment output contains `index.html` at its root.
7. In the Pages project → Custom domains, add `babadata.com.ng` and then `www.babadata.com.ng` if desired.

## Important backend note
The project also includes `server.ts` with Express API routes for payments and VTU operations. Cloudflare Pages static hosting does not run this Express server. The frontend may load after the Vite build, but payment/VTU API functions require a separately deployed backend (or a deliberate migration to Cloudflare Workers) and securely configured environment secrets. Do not put secret API keys in frontend variables.

## DNS and email
Once Cloudflare is authoritative for the domain, manage DNS there. Before removing or changing any DNS records, preserve any MX, SPF, DKIM, DMARC and other records needed for existing email services.
