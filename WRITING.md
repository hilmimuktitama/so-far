# How an agent turns a tracker into a story

This is the guide for writing `story.json`. For changing this repository, read `AGENTS.md`.

You decide two things: which sentences the story has, and what counts as progress for each.
You never state progress. `lens.mjs` works it out from the tickets.

1. **Get the tickets** into `tickets.json`. For Jira, save searches with `expand=changelog` and run `from-jira <site> <search.json>...`.
   For Linear, Trello or anything else, write the same shape through whatever access you have:
   `{key, url, title, text, status, assigned, history: [["2026-01-31", "todo|doing|review|done|dropped"], ...]}`
   Add `shipped: "2026-02-01"` when the version that holds it is out, and `left: {"EPIC-1": "2026-01-15"}` when it was moved out of an epic.
2. **Find the promise.** Read the epic, the PRD and the design document. Write 4 to 7 sentences in the present tense, as if finished, that a user of the product would recognise. Do not make one sentence per ticket.
3. **Give each sentence its reasons.** For each reason write `counts`: what someone would see if it were true.
4. **Sort the tickets under the reasons.** Read their full text, not only the title.
   - `makes`: when these are done, the reason is true.
   - `groundwork`: needed, but a user would notice nothing.
   - `trouble`: a problem someone reported about this reason. It is counted while open. It does not undo a release.
   If unsure, choose groundwork and tell the person.
5. **Look for what no ticket covers.** Search the whole tracker first. Then write `missing`, with a `quotes` entry where a ticket shows the gap. Quotes are checked word for word.
6. **Put the rest in `aside`** with a reason. Every ticket must be somewhere.
7. Run `check`, fix what it reports, run `view`, and show the person the sentences and the `counts` lines. They own both. Change them when the person disagrees.

## Not started, under way or finished

The steps are the same. Only the reading differs.

- **Under way**: the page shows what is true so far and what no ticket covers. If the release is a ticket, name it in `release`. Otherwise leave it out and the version dates decide.
- **Finished**: set `closes` to the epic. The page then compares the day the tracker closed it with the days the sentences came true.
  - Write the sentences from the design as it was *before* the epic closed. Check the document's history. A promise added later is not a broken promise.
  - An epic is often closed by moving work out of it. Look for tickets that once belonged to it, follow-up epics, and problems reported after the release. Search for the design's name and its commands. Fetch those too.
  - A ticket that fixed a crash in the promised behaviour belongs in `makes` if it was fixed before the release, and in `trouble` if it was reported after.

**Next time**, fetch the tickets again and run `check`. It lists new tickets the story does not know. Place those, and look again at every `missing`. Leave the sentences alone unless the promise changed.
