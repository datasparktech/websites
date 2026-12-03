# Instructions for Claude: DataSpark client site

This repo is a DataSpark Tech LLC client website. All content lives in `site.config.json`; `build.js` generates `dist/`.

When customizing for a client:
- For layout changes, prefer the `custom` block in `site.config.json` (see README) over editing `build.js`.
- Edit `site.config.json` only, unless the request needs a layout or feature change. Change `build.js` only for that.
- Use only facts the client provided. Never invent reviews, ratings, licenses, years in business, or prices. If something is missing, leave it empty and list it for the developer.
- Keep `slug` values lowercase-with-dashes and unique.
- Write service descriptions in plain, specific language with the city name included, for local SEO.
- After editing, run `node build.js` and fix any warnings.
- Pro features (`pro.paymentLink`, `pro.bookingLink`) only for clients on the $59/mo Pro plan.
