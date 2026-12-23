# Write a story

1. **Get the tickets** into `tickets.json`. See `format.md`. Include the epic itself.
2. **Look wider than the epic.** Read the design or product document it links to. Then search the tracker for the feature's name, its commands and its screens. You are looking for work that was moved out, follow-up epics and problems reported later. Add those that matter.
3. **Find the promises.** Take them from what the project told its users it would do, not from the ticket titles.
   Make a plain list for yourself, as if finished, in words a user of the product would recognise. Include the promises that have no ticket.
4. **Tell them as one story.** See "The paragraph" below. This is what people will read, so give it real care.
   Then give each sentence its reasons, and for each reason write `counts`.
5. **Sort the tickets under the reasons.** Read their full text, not only the title. A closed ticket may only add a button that answers "not supported". That is `groundwork`. If a ticket has no text, judge by the design and the tickets it links to. If still unsure, choose `groundwork` and tell the person.
6. **Look for what no ticket covers.** Search the whole tracker first, then write `missing`. Name it in `gap`, in at most 10 plain words that read well after "Nobody is on:", such as "refunds for expired cards". A sentence is as true as its weakest reason, so one gap keeps it light.
   Also name what is `stuck`: tickets marked blocked, or whose text says they wait on something.
7. **Sort the open problems.** Read the comments too. Ask: does `counts` still hold for a user today? If not, `breaks`. If so, `trouble`, and `limit` if it only works under a condition.
8. **Put the rest in `aside`.** Every ticket must be somewhere.
9. **Check and build**, in the project folder. Fix what `check` reports. Do not work around it.

   ```sh
   node SKILL/scripts/lens.mjs check tickets.json story.json
   node SKILL/scripts/paragraph.mjs tickets.json story.json
   ```

   Only if the person wants every reason and ticket on one page: `node SKILL/scripts/lens.mjs view tickets.json story.json`.

10. **Read the result against the product.** For each bold sentence, find something that shows it holds: the release notes, the documentation, or trying it. The owner's word alone is not enough. A release date in the tracker shows that it shipped, not that it works. If that is all you had, say so in one line.

## The paragraph

The reader is busy and new to this. They should finish it in under a minute and be able to tell someone else.

The list from step 3 is not the paragraph. Write a short story that a stranger would want to finish, and let the promises live inside it.

- **Begin with a situation**: what life was like before, or the moment someone needs this. One or two sentences may only set the scene. Mark them `"scene": true`. They must be true too: take them from the design's own reasons for the project.
- **Follow one person** who uses the product: an operator, a customer, a nurse. Give them a role, not an invented name.
- **Let each sentence lead to the next**: something happens, so something follows. Use time, cause and contrast.
- **Order by the person's experience**, not by tickets, teams or release dates.
- **End somewhere**: with what is different for them now.
- Vary the length and the openings. No two neighbours should start the same way. Do not begin sentence after sentence with "A user can".
- No ticket numbers, team names, internal names or abbreviations. If a word needs the project to explain it, use another.
- Stay plain and concrete. No slogans and no praise such as "seamless" or "powerful".
- At most 7 sentences and 100 words. Join promises that belong to the same moment. A joined sentence is only as true as its weakest part, so keep promises apart if one is done and the other is far away.
- Tell it as if everything is finished. The weight says what is not. Never write "soon", "will" or "partly".

A list:

> A customer can pay with a saved card. A customer can get a refund. A customer can see past orders.

A story:

> *Buying a second time used to feel like buying the first.* Now a returning customer pays with one tap, because the shop remembers their card. If the shoes don't fit, the money is back before the parcel is. And next spring, when they want the same pair, it is still there in their orders.

**Test it.** Shuffle the sentences. If nothing is lost, it is still a list: write it again. Then read it aloud once. Then check that every promise from step 3 is in there, and that no pretty phrase promises something the project did not.

## The layers beneath

The paragraph opens in place, one layer at a time, and the reader sets the pace. Each layer must be worth the step.

1. **The paragraph.** Enough on its own. Someone who stops here has understood.
2. **`more`**: one sentence for each reason, at most 30 words. It tells the same moment again, more slowly: what the person does, sees or no longer worries about. Read them one after another. Together they must sound like the next few lines of the same story, not like a list of features.
3. **`counts`**: what it looks like when it is true, in one plain sentence. The page adds where it stands, in words.
4. **The tickets.** The page shows a few at a time.

Never repeat a layer in the next one. If you have nothing to add, leave `more` out. The page then uses the reason's `text`.

## Under way

If the release is a ticket, name it in `release`. Otherwise the version dates decide.

## Finished

- Set `closes` to the epic. The full story then compares the day it closed with the days the sentences came true.
- Take the promises from the design as it was before the epic closed. Look at the document's history. If its page is closed to you, try the wiki's API for older versions. If neither works, use the current text and tell the person. A promise added later is not a broken one.
- A fix for a crash in the promised behaviour belongs in `makes` if it came before the release, and in `trouble` or `breaks` if it was reported after.
