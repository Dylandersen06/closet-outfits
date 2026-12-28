# Closet Outfits

Take pictures of your clothes. One item per photo, or a whole pile in one shot. The app
finds each piece, cuts it out, works out what it is (tops, bottoms, dresses, jackets,
shoes, accessories, plus colors, style and warmth), sorts your closet, and puts outfits
together.

- **Profiles:** create a profile with a username and password. Your closet and saved
  outfits are stored in your profile, so they show up on any phone or computer you sign in on.
  You can also use it without a profile (saved on that device only), and move those items
  into a profile later.
- **Add clothes:** pick or take photos. Several items in one photo are split up automatically.
- **My closet:** everything you own, with counts, search, and **Sort by** type, color, style,
  warmth or newest. **Organize** lets you select items and move them to the right group.
- **Get dressed:** one box. Type or voice-type where you're going ("dinner at The Tavern in
  State College Friday"). The AI looks up named restaurants and venues online, works out the
  dress code and vibe, and builds outfits from your closet.
- **Account:** Free plan (30 photo scans and 10 outfit requests a month) or Pro (unlimited),
  paid monthly through Stripe. Members can manage or cancel from the Account tab.
- **Saved:** outfits you hearted.

## Deploy on Vercel (its own project)

1. Import this GitHub repo as a **new Vercel project**.
2. In the project, open **Storage** and add:
   - **Upstash for Redis** (from the Marketplace), connected to this project. Stores profiles and closets.
   - **Blob**, connected to this project. Stores the clothing photos.
   Vercel adds their keys to the project for you.
3. In **Settings → Environment Variables**, add `ANTHROPIC_API_KEY`
   (from https://console.anthropic.com). This powers auto-sorting, multi-item photos and the stylist.
4. **Payments (for Pro):** in Stripe (https://dashboard.stripe.com), create a Product called
   "Closet Pro" with a monthly price, and copy its **price ID** (starts with `price_`). Then add to Vercel:
   - `STRIPE_SECRET_KEY` — from Stripe → Developers → API keys (starts with `sk_`)
   - `STRIPE_PRICE_ID` — the price ID
   - `PRO_PRICE_LABEL` — what the app shows, e.g. `$4.99/month`
   - For **Pro XL** (closets over 150 pieces): add a second monthly price to the same product
     (e.g. $6.99) and set `STRIPE_PRICE_ID_XL` to its price ID and `XL_PRICE_LABEL` to `$6.99/month`.
     Pro members are only moved to XL when they tap **Upgrade to XL** and confirm.
   - In the Customer portal settings, also allow switching between the Pro and Pro XL prices.
   - In Stripe → Developers → Webhooks, add an endpoint `https://YOUR-APP/api/billing/webhook`
     with events `checkout.session.completed`, `customer.subscription.updated` and
     `customer.subscription.deleted`, then add its signing secret as `STRIPE_WEBHOOK_SECRET`.
   - In Stripe → Settings → Billing → Customer portal, turn the portal on (for "Manage subscription").
5. Redeploy. Open the link on your phone and use **Share → Add to Home Screen**.

Without storage the app still runs, saving on each device only. Without the AI key you sort
items by hand and outfits come from the built-in color matcher.

Note: item photos are stored in Blob at long, random links, so they are private unless
someone has the exact link.

## Hanger photos

After the app finds each piece, it asks an image model on Vercel AI Gateway
(default `google/gemini-3.1-flash-lite-image`, about 3–4¢ per piece) to redraw it hanging
neatly on a hanger, stretched out and wrinkle-free. It signs in with the Vercel project's own
credentials, so there's no key to add; the cost comes out of your Vercel AI Gateway credits.
Your original photo is kept too (tap an item, then "Your photo"). Set `RENDER_MODEL` to use a
different model, or `RENDER_OFF=1` to switch the redraw off.

## Owner account

Add `OWNER_USERNAMES` in Vercel → Settings → Environment Variables with your username
(comma-separate more than one). Owners never pay, have no limits, and get an Owner section in the
Account tab with sign-up numbers, this month's AI use, and a way to give someone Pro for free.
Redeploy after changing it.

## License

Closet is open source under the GNU AGPL v3 (see LICENSE.md), because the on-device
background remover it uses (@imgly/background-removal) is AGPL. Keep this repository public,
or buy a commercial license from IMG.LY, if you change that.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev
```
