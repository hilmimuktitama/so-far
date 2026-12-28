# Write a story

1. **Get the tickets** into `tickets.json` using the least-friction read-only path in `format.md` (existing connected read integration or logged-in CLI first, then `github.mjs`/`jira.mjs`/`linear.mjs` with `auto`, then CSV/JSON export). Save the design or product document into `design.md`, with its headings, if one is reachable — do not stall if there is none; build the story from the tickets and note that `design.md` was missing. Include the parent/epic item if there is one, then run:

   ```sh
   node SKILL/scripts/lens.mjs check-tickets tickets.json
   node SKILL/scripts/lens.mjs inspect tickets.json
   ```

   `inspect` gives you a compact digest of open, done, and dropped tickets (including unassigned, blocked, and post-ship updates) so you can scan long exports quickly.
2. **Look wider than the epic.** Read the design. Then search the tracker for the feature's name, its commands and its screens. You are looking for work that was moved out, follow-up epics and problems reported later. Add those that matter.
3. **Find the promises.** Take them from what the project told its users it would do, not from the ticket titles.
   Go through the design one section at a time and write each promise in `promises`, as if finished, in words a user of the product would recognise. Do this before you write the paragraph. Then give every heading of the design its promise in `design`, or `not: ` and why. Include the promises that have no ticket, and the quiet ones that are easy to miss: limits, permissions, moving or repairing things, seeing what goes on, upgrades, and being ready for real use.
4. **Write the paragraph.** See "The paragraph" below. This is what people will read, so give it real care.
   Then give each sentence its reasons, and for each reason write `counts`. Name in `promises` the reason that carries each promise. Also name the ticket that delivers it, if there is one.
   **The paragraph is not the list of promises.** It holds the few that a newcomer needs. A small promise waits underneath, as a reason of the sentence it belongs to or as part of a wider reason, and the sentence does not mention it. If you have to squeeze something in, leave it underneath.
   Put an unfinished small promise under a sentence that is unfinished too, or give it its own. One unfinished reason takes the bold from the whole sentence, even if the sentence never mentions it.
5. **Sort the tickets under the reasons.** Read their full text, not only the title. If a closed ticket says that it is not out yet, import again with its key in `unreleased` (see `format.md`). A closed ticket may only add a button that answers "not supported". That is `groundwork`. If a ticket has no text, judge by the design and the tickets it links to. If still unsure, choose `groundwork` and tell the person.
6. **Look for what no ticket covers.** Search the whole tracker first, then write `missing`. Name it in `gap`, in at most 10 plain words that read well after "Nobody is on:", such as "refunds for expired cards". A sentence is as true as its weakest reason, so one gap keeps it light.
   Also name what is `stuck`: tickets marked blocked, or whose text says they wait on something.
7. **Sort the open problems.** Read the comments too. An open problem does not remove the bold by itself. Almost everything people use has bugs. Read `counts` and ask: does it fail for everyone who tries, every time?
   - Every time: `breaks`. "Every saved card is refused" breaks "a customer pays with a saved card".
   - Sometimes, for some, or only after something else goes wrong: `trouble`. It works, and it has a risk. "Payment can hang when two people pay at once" is serious, but customers do pay with saved cards.
   - Under a condition you can name: also write `limit`.

   If the problem breaks a different promise, put it under that one.

   Then pick the few that could really hurt a user: lost data, a crash, something that happens without asking, being unable to go back. Say each one in `risk`, in plain words. Leave out rare cases, wording and cleanup. If every sentence has a risk, you picked too many.
8. **Put the rest in `aside`.** Every ticket must be somewhere.
9. **Check and build**, in the project folder. Fix what `check` reports. Do not work around it. After `Fine.` it may ask questions about things it noticed but cannot judge. Answer each one for yourself from the ticket text, and change the story where the answer says so. "No" is a good answer.

   ```sh
   node SKILL/scripts/lens.mjs check tickets.json story.json
   node SKILL/scripts/lens.mjs finish
   ```

   Only if the person wants every reason and ticket on one page: `node SKILL/scripts/lens.mjs view tickets.json story.json [out.html]` (writes `story.html` by default).

10. **Read the result against the product.** For each bold sentence, find something that shows it holds: the release notes, the documentation, or trying it. The owner's word alone is not enough. A release date in the tracker shows that it shipped, not that it works. If that is all you had, include it in the single evidence note.

## The paragraph

Write it the way a good colleague explains a project to someone who just joined: plain, connected and quick to follow. "Story" means that it has an order and each sentence follows from the last. It does not mean fiction.

- **Start with the problem**, in one factual sentence: what was hard or missing before. Mark it `"scene": true`. Take it from the design's own reasons for the project. Leave it out if you have no source for it.
- **Then what the project does about it**, then what that lets people do, then what else it covers. Put the most important thing first.
- Follow what the person does next. Instead of repeating “They can also”, connect the actions directly. “Customers download receipts from past orders. If they need a copy elsewhere, they can email it.”
- **Say who does what.** Use the real names of things a newcomer would know, and real roles: operators, customers, shops. Name the product.
- Use everyday verbs and exact facts: "one command", "twice the expected traffic", "Spanish and Portuguese".
- **No literary effects.** No invented scenes, characters, weather or nights. No suspense, metaphors, moods, slogans or clever endings. No praise such as "seamless".
- No ticket numbers, team names, internal names or unexplained abbreviations.
- For a small project, aim for two or three short sentences. At most 7 sentences and 100 words. Join promises that belong together, and keep the whole of each: "ask for a late checkout" is only half of "ask for a late checkout and get the answer in the app". A joined sentence is only as true as its weakest part, so keep promises apart if one is done and the other is far away.
- Write `text` as if everything is finished. Never write "soon", "will" or "partly".
- **Write `yet` beside it**, the same thought while the promise does not hold: "Guests cannot check out with a wallet yet." Code shows it until the sentence is bold, so nobody reads a promise as a fact when the weight gets lost, as it does in plain text or a screen reader. It must stay true at every step on the way, so give no reason, date or progress. If a sentence joins several things, some may work already: "Customers cannot yet both return an order and split the refund."

A list, with nothing holding it together:

> A customer can pay with a saved card. A customer can get a refund. A customer can see past orders.

Still a list, only with different subjects:

> Now customers can pay with a saved card. A new customer can start without an account. An old account can be moved over. Staff can see every payment.

Too much:

> Once, buying a second time felt like buying the first. But the shop remembers, and with one tap the shoes are on their way.

Right:

> *Returning customers had to enter their card for every order.* Now the shop saves the card, so a repeat order takes one tap. If something doesn't fit, they can ask for a refund from the same page. Past orders are kept there too, which makes it easy to buy the same thing again.

**Test it.** Say it out loud to an imaginary colleague. If you would feel silly, it is too literary. Then swap two sentences in the middle. If it reads just as well, it is a list: say why the second follows from the first, or join them. Last, check that nothing promises more than the project did.

## The layers beneath

The paragraph opens in place, one layer at a time, and the reader sets the pace. Each layer must be worth the step.

1. **The paragraph.** Enough on its own. Someone who stops here has understood.
2. **`more`**: one sentence for each reason, at most 30 words. It adds the next thing a curious colleague would ask: how it works, for whom, or how far it goes. Add a fact, not a mood. Read one after another, they should sound like the same person still explaining.
3. **`counts`**: what it looks like when it is true, in one plain sentence. The page adds where it stands, in words.
4. **The tickets.** The page shows a few at a time.

The page colours a sentence in red when something open stops it (`stuck` or `breaks`), and in amber when something could go wrong (`risk`) — at most those two text colours, with underlines used sparingly rather than across whole sentences. The same colour leads down to the cause. You never choose a colour. You name the ticket and the cause, and the colour goes away when that ticket is over.

Never repeat a layer in the next one. If you have nothing to add, leave `more` out. The page then uses the reason's `text`.

## Under way

If the release is a ticket, name it in `release`. Otherwise the version dates decide.

## Finished

- Set `closes` to the epic. The full story then compares the day it closed with the days the sentences came true.
- Take the promises from the design as it was before the epic closed. Look at the document's history. If its page is closed to you, try the wiki's API for older versions. If neither works, use the current text and tell the person. A promise added later is not a broken one.
- A fix for a crash in the promised behaviour belongs in `makes` if it came before the release, and in `trouble` or `breaks` if it was reported after.
