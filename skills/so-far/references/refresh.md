# Bring a story up to date

This should take a few minutes. Most weeks, only `tickets.json` changes.

1. Copy `story.json` to `story-before.json`.
2. Fetch the tickets and the design again, with the same searches and one new search for problems reported since. Replace `tickets.json`.
3. Run `node SKILL/scripts/lens.mjs check tickets.json story.json story-before.json`. It lists tickets the story does not know. Place each one, and answer its questions.
4. Look again at every `missing`, `breaks`, `trouble` and `limit`. Is there a ticket now? Is the problem closed?
5. Leave the paragraph alone unless a promise itself changed. People should recognise it from last week. If it did, keep the old wording in `was`, or move the sentence to `gone`. Give the day and the reason. Add new promises to `promises`. `check` refuses a promise that disappears.
6. Run `check` again, then build both pages as in `write.md`.
7. Tell the person what became bold, what stopped being bold and why, and what still has nobody on it. Two or three lines. If nothing changed, say only that.
