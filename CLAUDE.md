your a senior and expirenced web ui designer with 10 of plus expirence and you create absoulte the best websits and ui 
follow the instructions in claude.md file and build 

# Rules

Follow these rules in every stage.

## PROJECT
A website for a mobile shop in Kakinada, India. Customers find any Apple or Samsung product the shop sells, see the EMI, and ask an assistant that types or talks. Staff update products, prices and offers.

## HOW WE WORK
- One stage at a time. Start each stage with a short plan and the packages you want to add, and wait for my yes before installing.
- End each stage by running all tests, listing what passed and failed, and showing screenshots at 390px and 1280px. Then stop.
- Never open accounts, spend money, put anything online or make the code public. Tell me the step and I will do it.
- Keep a file PROGRESS.md with what is done, what is left and what you were unsure of.

## STACK
React, TypeScript, Vite, Tailwind, shadcn/ui. Server code on Cloudflare Workers, database Cloudflare D1, photos in R2. Everything must run on my computer first. Tests: Vitest and Playwright. Read the current official docs before using any service.

## SECRETS
Keys live only in .dev.vars on my computer and in Cloudflare secrets. Add .dev.vars to .gitignore before anything else, and keep .dev.vars.example with names only. Never print a key, ask me to paste one in chat, or send one to the browser.

## TRUTH
- Prices, offers, stock and shop details come only from the shop's data. Never invent one. Missing means "Ask the shop".
- Sample data is marked SAMPLE on screen.
- Every offer has okToTell, which starts false, and a place where it works. Customers and the assistant see an offer only when okToTell is true, it works at this shop and today is inside its dates. If an offer has no end date, show it with "Ask the shop for the last date".
- If the shop has filled its own price, show that. If not, show the price from Apple India, Samsung India or the named seller, with the source and the date it was read, plus "Ask the shop for its price". Never call another seller's price the shop's price.
- What Bajaj's website lists is not an offer at this shop.
- Amounts come only from lib/emi.ts. No AI ever works out an amount.
- Every result says: "This is an estimate. The lender decides the loan."
- Never promise loan approval. Never ask for or store Aadhaar, PAN, card or bank details.

## LOOK
White page, text #111111, small text #5C5C60, pale grey #F4F4F5 behind choices. No other colours, except soft shading and shadows made from these four. Glass (translucent white, blur, thin bright edge, soft shadow) only on the selected card, bottom bar and assistant panel, and solid white where blur is not supported.

The selected card also has a 2px #111111 edge, a bright inner line and a slight lift, so it stands out at a glance. A very soft grey shape sits behind the selected card and the bottom bar, so the blur can be seen.

Until the shop gives its own photos, products are large drawings with soft shading, not thin outlines. A phone drawing shows its model name on the screen and copies no real design.

Fonts: Anek Latin and Anek Telugu, hosted with the site. Monthly EMI 40px, product name and price 32px bold on the product page and 20px bold on cards, headings 24px, text 17px, small print 14px or more in #5C5C60 or darker. Side space 20px, section gap 32px, touch targets 48px or more. Gentle press and select movement, switched off for reduced motion. Contrast at least 4.5 to 1. Full keyboard use. Exception (26 Dec 2026): the huge product name behind a phone, and the one sentence that lights up while scrolling, may be larger.

No Apple or Samsung logos, fonts or videos, and no pictures copied from their websites or other shops. Product photos only with written permission or a free licence that allows business use, with the credit on the site.

## LANGUAGES
English and Telugu now, Hindi next. All text in one file per language.

## 21ST.DEV PARTS
I will paste code from 21st.dev. Use a part only if its licence is MIT, and keep its notice in LICENSES.md. If I have not pasted a part, build a simple version yourself.
