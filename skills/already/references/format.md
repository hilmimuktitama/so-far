# The files

## tickets.json

`{ "collected": "2026-02-20", "tickets": [ … ] }`, where `collected` is the day you fetched them. The page speaks for that day. A plain list also works and counts as today. One entry for each ticket:

```json
{
  "key": "SHOP-12",
  "url": "https://tracker.example/SHOP-12",
  "title": "Pay with a saved card",
  "text": "The full description.",
  "status": "Done",
  "assigned": true,
  "history": [["2026-01-10", "todo"], ["2026-01-20", "doing"], ["2026-02-01", "done"]],
  "shipped": "2026-02-10",
  "left": { "SHOP-1": "2026-01-15" }
}
```

- `history`: oldest first. The first entry is the day it was created. States: `todo`, `doing`, `review`, `done`, `dropped`. Work closed without being done (won't do, duplicate, invalid) is `dropped`.
- `shipped`: the day the version that holds it came out. Leave it out if you do not know.
- `unreleased`: `true` if it is done but only planned for a version that is not out. A problem whose fix is not out is still a problem.
- `parent`: the epic it is in. `with`: set by the import when a finished ticket has no version of its own and went out with its epic. `shipped` is then the day of the epic.
- `left`: epics it was moved out of, and when. Leave it out if none.

If the tracker gives no history, use the created date and the date it reached its current state. Tell the person that past days are less exact.

### Jira

Save search results that include the change history (`expand=changelog`) and these fields:
`summary,description,status,resolution,created,updated,resolutiondate,fixVersions,assignee,parent`, and the field called "Epic Link" if the site has one (its id looks like `customfield_10014`). Get every page of results. To find what is inside an epic, try `parent = KEY` first, then `"Epic Link" = KEY`. Compare the number with what the epic page shows, if you can. Then, in the project folder:

```sh
node SKILL/scripts/lens.mjs from-jira https://your-site.atlassian.net search1.json search2.json
```

It writes `tickets.json`. If a tool only shows you tickets and cannot save them, write `tickets.json` yourself in the shape above. New Jira sites return descriptions as nested objects. Turn those into plain text first.

### Linear

If the person gives you a read-only API key, keep it in a file or in `LINEAR_API_KEY`, never in the chat or in a command. In the project folder:

```sh
node SKILL/scripts/linear.mjs list KEY_FILE
node SKILL/scripts/linear.mjs get KEY_FILE "Team key or project name"
```

Write `env` instead of `KEY_FILE` to use `LINEAR_API_KEY`. If you reach Linear another way, write `tickets.json` yourself. Linear does not know when work was released, so name the launch ticket in `release`. If there is none, ask the person what "out" means here.

### Trello and others

There is no import. Write `tickets.json` yourself through whatever access you have. In Trello, a list is a state and card activity is the history. Ask the person what each list means if the name does not say.

## design.md

The design or product document as text, with its headings as `#` lines, next to `story.json`. Save the page, or the wiki's answer with the page body in it, then in the project folder:

```sh
node SKILL/scripts/lens.mjs design saved-page.html
```

Or write it yourself, word for word. If there is no such document, leave the file out and tell the person.

## story.json

```json
{
  "title": "Checkout",
  "closes": "SHOP-1",
  "release": ["SHOP-40"],
  "promises": [
    ["Pay with a saved card", "a saved card can be used again", "SHOP-12"],
    ["Expired cards are replaced", "a saved card can be used again"]
  ],
  "design": {
    "Saved cards": "Pay with a saved card",
    "Card expiry": "Expired cards are replaced",
    "Database changes": "not: users never see it"
  },
  "sentences": [
    { "text": "Returning customers had to enter their card for every order.", "scene": true },
    {
      "text": "Now the shop saves the card, so a repeat order takes one tap.",
      "was": [{ "text": "Now the shop saves every card, so any order takes one tap.", "until": "2026-02-03", "why": "Guests were moved to a later project." }],
      "because": [
        {
          "text": "a saved card can be used again",
          "more": "The card is saved after the first order, and customers can remove it.",
          "counts": "A customer with a saved card pays without typing it.",
          "makes": ["SHOP-12"],
          "groundwork": ["SHOP-9"],
          "missing": "a ticket for cards that have expired.",
          "gap": "cards that have expired",
          "breaks": ["SHOP-51"],
          "trouble": ["SHOP-48"],
          "limit": "Visa and Mastercard only.",
          "quotes": [["SHOP-51", "every saved card is refused"]]
        }
      ]
    }
  ],
  "gone": [{ "text": "A customer can split a payment", "until": "2026-01-30", "why": "Given up in planning." }],
  "aside": { "SHOP-33": "Tests" }
}
```

Leave out any field you do not need.

| Field | Meaning |
|---|---|
| `closes` | The epic, if it should be compared with the story. It must be in `tickets.json` too |
| `release` | Tickets that put the work in people's hands. Without them, `shipped` dates decide |
| `promises` | Every promise the project made, and the `text` of the reason that carries it. Several can share one reason. Third, the ticket in its `makes` that delivers it, or a list of them. Leave it out if no ticket does. `check` refuses a promise that no reason carries |
| `design` | Every heading in `design.md`, with the promise it makes, or `not: ` and why it promises nothing. A heading also speaks for the headings below it, so use `not:` high up only if nothing below promises anything |
| `text` | One sentence of the paragraph, with its punctuation. In a reason, a short phrase that also makes sense alone |
| `scene` | `true` for a sentence that only sets the scene. It has no reasons. At most 2 |
| `more` | The next thing a curious colleague would ask, in one sentence of at most 30 words. Read when the sentence is opened |
| `counts` | What someone would see if the reason were true |
| `makes` | When these are done and out, the reason is true |
| `groundwork` | Needed, but a user would notice nothing |
| `missing` | What no ticket covers. Start with "a ticket for" |
| `gap` | The same in at most 10 plain words, read after "Nobody is on:". Needed with `missing`. Also useful when the work got its ticket late |
| `stuck` | Work that is waiting on something: `[["SHOP-52", "the bank's approval"]]`. Ticket, then at most 10 plain words read after "Stuck:". Shown until that ticket is over |
| `breaks` | An open problem that makes `counts` fail for everyone, every time. A problem that only happens sometimes is `trouble`, with a `risk`. It takes the bold away. Needs a quote |
| `trouble` | Any other problem reported. Shown while open. Does not change the weight |
| `risk` | What could go wrong for a user, for the few problems in `trouble` or `breaks` that matter to them: `[["SHOP-48", "a deleted card can show up again"]]`. Ticket, then at most 12 plain words read after "Could go wrong:". Needs a quote. Shown until that ticket is over |
| `limit` | A known limit on something that does work |
| `quotes` | Ticket and exact words. Exact words, apart from spacing, compared with its title and `text`. If the proof is in a comment, add that comment to the ticket's `text` when you fetch it |
| `was`, `gone` | Earlier wording, and promises given up. Never removed |
| `aside` | Every ticket not used above, and why. Use the same few reasons, so they group |
