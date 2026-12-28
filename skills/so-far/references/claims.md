# Check an update

Someone has an update, written by a person or an AI, and wants to know if the tracker supports it. You find what each part of it claims and which tickets carry that. Code decides whether it is right. Never say in `claims.json` that a claim is right or wrong.

1. Make the folder as for a story. Save the update as `update.md`, word for word. Import the tickets to `tickets.json` and read them all, comments included. Read `write.md` for how to import, and to mark a ticket whose own text says that it is switched off, only for staff or not out as `unreleased`. Save the design as `design.md` if there is one.
2. Write `claims.json`.
3. Run `node SKILL/scripts/lens.mjs check-update` in that folder. Fix every error. Answer every question by reading the ticket again.
4. Run `node SKILL/scripts/lens.mjs finish-update`. It writes `update.html` and prints the reply.
5. Give the person that reply exactly. Add one short note only for what you could not read, then a link labelled “Open the checked update” to `update.html`. Do not rewrite the update unless they ask.

## claims.json

```json
{
  "written": "2026-02-25",
  "claims": [
    {
      "quote": "Guests can check out with an express wallet",
      "says": "usable",
      "text": "Check out as a guest with an express wallet",
      "makes": ["SHOP-13"],
      "breaks": ["SHOP-21"],
      "risk": [["SHOP-21", "every express wallet payment fails"]],
      "quotes": [["SHOP-21", "every express wallet payment fails after the address step"]]
    },
    { "quote": "with Visa or American Express", "says": "detail", "against": [["SHOP-10", "Visa and Mastercard only"]] }
  ],
  "silent": [{ "text": "Download a PDF receipt", "makes": ["SHOP-12"] }],
  "design": { "Guest checkout": "Check out as a guest with an express wallet", "Receipts": "Download a PDF receipt" },
  "aside": { "This is a big step for the shop": "an opinion" }
}
```

| Field | Meaning |
|---|---|
| `written` | The day the update was written, if you know it. Then a claim that was right on that day is shown as out of date, not as wrong |
| `quote` | The exact words that make the claim, as short as they can be and still make sense. Two claims never share words. Split "guests can pay and get a receipt" into two |
| `says` | What the words claim. Take them as a newcomer would |
| `text` | What it is about, as a short phrase that makes sense alone |
| `makes`, `groundwork`, `breaks`, `trouble`, `risk`, `quotes` | As in a story, see `format.md`. Leave `makes` out if no ticket covers it. Never pick a ticket that only sounds alike |
| `silent` | What the design promises and the update does not mention |
| `design` | Every heading of `design.md`, with the `text` it belongs to, or `not: ` and why |
| `aside` | Words that claim nothing a ticket could show, and why: a title, an opinion, a list of what was promised |

| `says` | The update claims that | Also needs |
|---|---|---|
| `usable` | People can do it today | `on` if it names the day it came out |
| `not usable` | People cannot do it yet, or not now | |
| `released` | It came out, whatever happened to it afterwards | `on` if it names the day |
| `built`, `started`, `not started`, `dropped` | The work is finished, under way, not begun, given up | |
| `planned` | It comes out on a day | `on`, that day. For a fix, put its ticket in `breaks` |
| `count` | A number of things can be used, or cannot | `number`, `counts`: `usable` or `not usable`, and `of`: the `text` of everything counted, from `claims` and `silent` |
| `detail` | Anything else a ticket could show: a cause, a number, a limit, who does what | `quotes` if a ticket says the same, `against` if a ticket says something else, neither if no ticket says it |

Compare a `detail` word by word: names, numbers, dates and "every" or "some". Quote the ticket on the exact point. Everything else is worked out by code, so use `detail` only when no other word fits. Give a `detail` a `text` too when it is the only claim about a promise: the reply shows it beside short words.

`on` is a day, or only the month when the update says no more: `2026-11`. A plan with no month at all is a `detail`.

When a feature is mentioned twice, such as "it promises refunds" and "refunds are out", put the first in `aside` and the second in `claims`.
