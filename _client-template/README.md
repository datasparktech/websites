# DataSpark Tech LLC: Client Site Template

One config file plus one build script turns a client's intake form into a complete, fast, SEO-ready local business website.

- `site.config.json`: all of the client's content (name, phone, services, reviews, colors, and so on)
- `build.js`: generates the site into `dist/`. No dependencies, just Node 18+.
- `assets/`: put the client's logo and photos here. They are copied to `dist/assets/`.

What gets built: a home page, one SEO page per service (`/services/<slug>.html`), a thank-you page, `sitemap.xml`, `robots.txt`, LocalBusiness schema markup, a click-to-call mobile bar, a quote form, and a Google Map.

---

## New client in 6 steps

1. **Copy the template** into a new private GitHub repo named after the client (for example `client-lonestar-plumbing`).
2. **Fill in `site.config.json`** using the client's intake form. Delete the sample reviews and add real ones.
3. **Add photos** to `assets/` and reference them in the config, for example `"heroImage": "assets/hero.jpg"`, `"logo": "assets/logo.png"`, and gallery entries `{ "src": "assets/job1.jpg", "alt": "New water heater install" }`.
4. **Build and check:** run `node build.js`, then open `dist/index.html` in a browser. Check it on your phone too.
5. **Deploy a preview** (see below) and send the client the preview link.
6. **After payment:** connect their domain, set `site.domain` in the config, rebuild, and submit `sitemap.xml` in Google Search Console.

> Tip: paste the client's intake answers into Claude along with `site.config.json` and ask it to fill in the config. Then review every field yourself.

---

## Config cheat sheet

| Field | What it does |
| --- | --- |
| `business.*` | Name, phone, email, hours, badges, and social links. Shown site-wide and in schema markup. |
| `business.showAddress` | Set to `false` for service-area businesses that don't want their home address shown. |
| `site.primaryCta` | `call` (default), `quote` (scrolls to the form), or `book` (uses `pro.bookingLink`). |
| `site.theme` | Brand colors plus any Google Font name. |
| `services[]` | Each service gets a card and its own page. Keep `slug` lowercase-with-dashes. |
| `reviewSummary` | Star rating and count shown in the hero and schema. Must match their real Google profile. |
| `contactForm.web3formsKey` | Free key from web3forms.com that emails form submissions to the client. Without a key, the form opens the visitor's email app. |
| `pro.paymentLink` / `pro.bookingLink` | **Pro plan only.** A Stripe Payment Link and a Calendly/Cal.com link. Adds a "Book or pay online" band. |
| `analytics.googleAnalyticsId` | Optional GA4 ID (`G-XXXXXXX`). |
| `credit` | Footer credit link back to DataSpark. Set `text` to `""` to hide it. |

---

## Hosting

**Starter and Care plans: Cloudflare Pages (free; commercial sites allowed)**
1. Cloudflare dashboard, then Workers & Pages, Create, Pages, and Connect to Git. Pick the client repo.
2. Build command: `node build.js`. Output directory: `dist`.
3. Deploy. The preview URL is `https://<project>.pages.dev`.
4. Under Custom domains, add the client's domain and follow the DNS steps.
5. Note: the free plan allows 100 Pages projects per account.

**Pro plan (payments/booking): Vercel Pro**
1. Vercel, then Add New Project, and import the client repo.
2. Build command: `node build.js`. Output directory: `dist`. Framework preset: Other.
3. Under Settings, then Domains, add the client's domain.
4. Vercel's free Hobby plan is for non-commercial use only, so client sites must go on your Pro team.

**Payments:** have the client create *their own* Stripe account, create a Payment Link there, and paste it into `pro.paymentLink`. The money goes directly to them. Never route client payments through your account.

---

## Before launch checklist

- [ ] No "Sample" text left. The build script warns you if sample reviews remain.
- [ ] Phone, email, hours, and service areas match the client's Google Business Profile exactly
- [ ] Form tested: a submission arrives in the client's inbox
- [ ] Click-to-call works on a phone
- [ ] `site.domain` set, then rebuilt (needed for the sitemap and canonical tags)
- [ ] Domain connected with HTTPS working
- [ ] Sitemap submitted in Google Search Console
- [ ] Website link added to the client's Google Business Profile

## Custom layouts (`custom` in site.config.json)

Written by Preview Studio in the DataSpark admin, or by hand. All optional: `custom.css`, `custom.hero`, `custom.home`, `custom.order`, `custom.sections` `[{id, after, html}]`, `custom.pages` `[{slug, title, description, html, nav}]`. Tokens: `{{name}}`, `{{phone}}`, `{{phone_link}}`, `{{cta_link}}`, `{{cta_text}}`, `{{contact_form}}`. Scripts, iframes, inline handlers and `javascript:` links are stripped. Full table in the client-template repo README.
