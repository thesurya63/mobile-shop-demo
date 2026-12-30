# Mobile Shop Demo

A demo website for a mobile phone shop in India. Customers find Apple and Samsung products, see the price and the monthly EMI, and ask an assistant. Staff update products, prices and offers on their own pages.

**Where it stands:** it runs on one computer. It is not online yet. The shop is made up: its name and number are samples, and the call button is switched off. Prices and offers were noted in December 2026 and may be out of date. One banner offer is still marked SAMPLE until the shop confirms it, and missing shop details say "Ask the shop".

![The home page on a computer](screenshots/final/home-1280.png)

<p>
  <img src="screenshots/final/home-390.png" alt="The home page on a phone" width="240">
  <img src="screenshots/final/product-390.png" alt="A product page on a phone" width="240">
  <img src="screenshots/final/how-emi-390.png" alt="How EMI works, on a phone" width="240">
</p>

## What it does

**For customers**
- Home page with a banner, categories, deals, an EMI calculator and the phone list
- Search by phone, watch or model name
- Product page with storage, ways to pay, offers and a full EMI statement
- EMI calculator: down payment, 6 to 24 months, and interest
- An assistant that answers typed questions using only the shop's data
- A quote to send to the shop
- English and Telugu

**For staff, at `/staff`**
- Products, prices, stock, offers and banner slides
- Upload many products from a file
- Quotes and chats from customers
- A history of every change

## Run it on your computer

You need [Node.js](https://nodejs.org) version 24 or newer and, for the browser tests, Microsoft Edge.

```powershell
npm install
npm run dev
```

Open http://localhost:5180. The first start makes a local database and fills it with the first data.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the website and the server part |
| `npm run staff` | Adds a staff member, or gives a new PIN |
| `npm run build` | Checks the types and builds the finished site |
| `npm test` | Unit and server tests (Vitest) |
| `npm run test:e2e` | Browser tests at 390px and 1280px (Playwright) |
| `npm run share` | A safe gate for a temporary public link, without the staff pages |

### Keys

Keys live only in a file named `.dev.vars`, which is never uploaded. `.dev.vars.example` lists the names.

- `STAFF_KEY` is made for you on the first start.
- `OPENROUTER_API_KEY` is for the assistant. Without it, the assistant asks customers to call the shop, and everything else works.

## Project tree

```text
mobile-shop-demo/
├── src/                     The website people see
│   ├── main.tsx             Where the website starts
│   ├── App.tsx              Puts the header, page, bottom bar and assistant together
│   ├── router.tsx           Which address shows which page
│   ├── language.tsx         English or Telugu
│   ├── styles.css           Colours, sizes, glass effect and movement
│   ├── pages/
│   │   ├── Home.tsx         Home page and product lists
│   │   ├── Product.tsx      One product, with offers and EMI
│   │   └── Photos.tsx       Photo credits
│   ├── components/          The parts of each page
│   │   ├── Header.tsx       Shop name, search, language, call button
│   │   ├── Banner.tsx       The moving banner
│   │   ├── Stage.tsx        The big phone with its huge name behind it
│   │   ├── Categories.tsx   Shop by category
│   │   ├── HomeParts.tsx    Hot deals, How EMI works, Why us, reviews
│   │   ├── HomeEmi.tsx      EMI calculator on the home page
│   │   ├── ProductCard.tsx  One phone in the list, large or small
│   │   ├── Statement.tsx    The full EMI statement
│   │   ├── Assistant.tsx    The chat panel
│   │   └── ui/              Small shared pieces, such as buttons and glass
│   ├── staff/               The staff pages: products, offers, banner, quotes, history
│   └── photos/              Phone photos, with their credits in index.ts
│
├── worker/                  The server part (Cloudflare Workers)
│   ├── index.ts             Receives every request
│   ├── login.ts             Staff sign-in with a PIN
│   ├── store.ts             Reads and saves in the database
│   ├── quotes.ts            Customer quotes
│   └── chat.ts              Talks to the AI for the assistant
│
├── lib/                     The rules, shared by the website and the server
│   ├── emi.ts               The only place where amounts are worked out
│   ├── offers.ts            Which offers may be shown today
│   ├── price.ts             The shop's price, or a named seller's
│   ├── quote.ts             What goes into a quote
│   ├── search.ts            Finding products
│   ├── schema.ts            The shape every product and offer must have
│   ├── assistant.ts         What the assistant is told, and checks on its answers
│   ├── tools.ts             The facts the assistant may look up
│   ├── hide.ts              Removes phone, ID, card and bank numbers from chats
│   └── ...                  Smaller helpers
│
├── text/                    Every word on the site, one file per language
│   ├── en.ts                English
│   └── te.ts                Telugu
│
├── catalog/                 The first products, offers, slides and shop details
├── data/                    Prices and offers as read, with source and date
├── migrations/              The database tables
├── public/                  Licence notices and security headers
│
├── scripts/                 Start the site, fill the database, add staff, share a link
├── tests/                   Tests of the rules in lib/
├── tests-worker/            Tests of the server part
├── e2e/                     Tests in a real browser, phone and computer sizes
│
├── screenshots/final/       Pictures of the finished site
├── reports/                 Results of the assistant's question tests
│
├── CLAUDE.md                The project's rules
├── LICENSES.md              Licences and photo credits
└── package.json, wrangler.jsonc, vite.config.ts ...   Settings
```

### How the parts work together

```text
Customer or staff
      │
      ▼
   src/  (website)  ───►  worker/  (server)  ───►  D1 database, R2 pictures
      │                        │
      └──────►  lib/  ◄────────┘        worker/chat.ts  ───►  AI for the assistant
          same rules for both
```

## Rules the code keeps

- Prices, offers and stock come only from the shop's data. Missing means "Ask the shop".
- Another seller's price is always named, with its date. It is never called the shop's price.
- Every EMI amount comes from `lib/emi.ts`, never from AI, and is shown as an estimate: the lender decides the loan.
- An offer is shown only when the shop has confirmed it and it is inside its dates.
- The site never asks for Aadhaar, PAN, card or bank details.

## Built with

React, TypeScript, Vite, Tailwind CSS, Radix UI, Cloudflare Workers, D1 and R2. Tested with Vitest and Playwright.

Licences and photo credits are in [LICENSES.md](LICENSES.md) and `src/photos/index.ts`. Apple and Samsung are trademarks of their owners. This site is not made or approved by them.
