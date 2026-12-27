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
- **Outfits:** type where you're going or what you're doing ("dinner date downtown",
  "internship interview") and tap **Dress me**: it works out the dress code and builds outfits
  that match. Or pick an occasion and weather yourself.
- **Saved:** outfits you hearted.

## Deploy on Vercel (its own project)

1. Import this GitHub repo as a **new Vercel project**.
2. In the project, open **Storage** and add:
   - **Upstash for Redis** (from the Marketplace), connected to this project. Stores profiles and closets.
   - **Blob**, connected to this project. Stores the clothing photos.
   Vercel adds their keys to the project for you.
3. In **Settings → Environment Variables**, add `ANTHROPIC_API_KEY`
   (from https://console.anthropic.com). This powers auto-sorting, multi-item photos and the stylist.
4. Redeploy. Open the link on your phone and use **Share → Add to Home Screen**.

Without storage the app still runs, saving on each device only. Without the AI key you sort
items by hand and outfits come from the built-in color matcher.

Note: item photos are stored in Blob at long, random links, so they are private unless
someone has the exact link.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the keys
npm run dev
```
