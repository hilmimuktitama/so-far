# Bring a story up to date

This should take a few minutes. Most weeks, only `tickets.json` changes.

1. Copy `story.json` to `story-before.json` and `tickets.json` to `tickets-before.json`.
2. Fetch the tickets and the design again, with the same searches and one new search for problems reported since. If the import fails, the previous `tickets.json` may still be there. Resolve the error before continuing. If you cannot, stop. Start with “AI can make mistakes.” Say what blocked the refresh and what you need in one or two sentences. Link to the last good story with its date. Do not repeat the old paragraph or present it as current.
3. Run `node SKILL/scripts/lens.mjs check tickets.json story.json story-before.json`. It lists tickets the story does not know. Place each one, and answer its questions.
4. Look again at every `missing`, `breaks`, `trouble` and `limit`. Is there a ticket now? Is the problem closed?
5. Leave the paragraph alone unless a promise itself changed. People should recognise it from last week. If it did, keep the old wording in `was`, or move the sentence to `gone`. Give the day and the reason. Add new promises to `promises`. `check` refuses a promise that disappears.
6. Run `check` again, then build the page and run `node SKILL/scripts/lens.mjs brief tickets.json story.json story-before.json tickets-before.json`.
7. Start with “AI can make mistakes.” Give the date and quote the change lines from the brief, including the reason for any lost availability. Keep any open blockers or gaps visible once. If nothing changed, use the brief’s unchanged line. Link to the updated story without repeating its paragraph.
