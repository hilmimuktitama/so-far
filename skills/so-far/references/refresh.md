# Bring a story up to date

Check identity before changing files. Every row needs a stable ID from the source. You may map a differently named ID column. Never fill blanks from titles, descriptions, row order or old tickets, even if the match looks unique. If IDs are missing, stop here. Start with “AI can make mistakes.” Ask for the IDs and link the last good story with its date.

1. Copy `story.json` to `story-before.json` and `tickets.json` to `tickets-before.json`.
2. Fetch the tickets and the design again, with the same searches and one new search for problems reported since. If the import fails, the previous `tickets.json` may still be there. Resolve the error before continuing. If you cannot, stop. Start with “AI can make mistakes.” Say what blocked the refresh and what you need in one or two sentences. Link to the last good story with its date. Do not repeat the old paragraph or present it as current.
3. Run `node SKILL/scripts/lens.mjs check tickets.json story.json story-before.json`. It lists tickets the story does not know. Place each one, and answer its questions.
4. Look again at every `missing`, `breaks`, `trouble` and `limit`. Is there a ticket now? Is the problem closed?
5. Leave the paragraph alone unless a promise itself changed. People should recognise it from last week. If it did, keep the old wording in `was`, or move the sentence to `gone`. Give the day and the reason. Add new promises to `promises`. `check` refuses a promise that disappears.
6. Run `check` again, then run `node SKILL/scripts/lens.mjs finish refresh` in the story folder to build the page and compare both snapshots.
7. Start with “AI can make mistakes.” Give the date and quote the change lines from the brief, including newly available parts of a still-plain sentence and the reason for any lost availability. Keep any open blockers or gaps visible once. If nothing changed, use the brief’s unchanged line. Link to the updated story without repeating its paragraph.
