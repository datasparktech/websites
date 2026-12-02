# Free-hosted client sites (free website offer, 10 DFW businesses)

One JSON per client: `free/<slug>.json` (same format as site.config.json).
Set in each file:
- `"site": { "domain": "https://websites.datasparktech.com/c/<slug>", ... }`
- `"credit": { "text": "Website by DataSpark Tech", "url": "https://websites.datasparktech.com/free-website.html" }`
- `"contactForm": { "portalKey": "<site public_key>" }` so leads reach the client's portal inbox.

Build: `node build-free.js` writes `../c/<slug>/`, served at websites.datasparktech.com/c/<slug>/.
When a client upgrades to their own domain: change `site.domain`, build with build.js, deploy to their
hosting, and replace `../c/<slug>/index.html` with a redirect to the new domain.
