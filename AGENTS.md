# so-far

A project, told as a short story whose words get heavier as they become true.

## The idea

**It is for people who are drowning in context.** The AI reads everything so that a person reads one paragraph. Judge each change by what it takes off the reader. A new mark, colour, number or section needs a very good reason. Detail waits until someone asks for it.
It helps a person understand the context. It is not proof of what is finished, so do not present it as proof. Every page says at the top that AI can make mistakes.

A tracker lists work. It does not say what is true. An epic can be closed while half its promise is unbuilt.
It keeps the tracker and changes the view: a few sentences a user of the product would recognise, each with its progress inside it.

| Layer | Decides | File |
|---|---|---|
| Tracker | What happened, and when | `tickets.json` |
| AI agent | Which sentences exist, what counts as progress, what no ticket covers | `story.json` |
| Code | How true each sentence is on any day, given what the agent decided | `scripts/progress.mjs` |
| Person | Whether the sentences and the meaning are right | corrects the agent |
| Person | How it looks, sounds and moves | `taste.json` |

## Rules that hold the idea together

1. **The agent never states progress.** `story.json` has no status field, and `check` rejects one.
   It still decides which open problems stop a promise, and the bold rests on that. Code cannot check it, so the page lists those decisions under More. Never claim that code alone decides.
2. **A sentence is as true as its weakest reason.**
3. **Groundwork is not progress a user can see.** It never makes a sentence true.
4. **Every ticket is accounted for**: under a reason or in `aside` with a why.
   Every heading of the design is accounted for too, so a promise cannot be skipped in silence.
5. **Quotes are word for word.** `check` compares them with the ticket.
   What code notices but cannot judge, it asks. A question never blocks. An error always does.
6. **Closed is not true, and built is not usable.** Usable means it is out.
7. **Read only.** Never write to anyone's tracker.
8. **The story is the product, and it is a story.** One connected paragraph, in the voice of a colleague who explains the project. Not a series of statements, and not literature. The agent is the layer beneath it. Do not turn this into a chat, an editor or a board.
9. **Never narrow a promise to make it bold.** If the promise really changes, keep the earlier wording visible.
10. **The reader sets the pace.** They never leave the paragraph. One touch opens one layer, where it stands. What they are reading does not move. Nothing plays, pops up or opens by itself, and one way back always works.
11. **Finesse, not decoration.** Font weight says what is true. Text colour uses at most two colours (beyond default ink) and says what needs care, and nothing else: red for what stops a sentence, amber for what could go wrong. Underlines may be used sparingly (for hover, links or subtle emphasis), never heavily across whole sentences. Code picks the colour from open tickets, words always say the same thing, and it leads to the cause. Spacing, quiet and motion may help someone keep their place. Icons, chevrons, ornament and any other colour that says something wait until the first milestone passes.
12. **Taste belongs to the person, without limits. Progress does not.** Simple fields in `taste.json` are checked, so nobody blurs the two looks by accident. A wild taste may change everything on the page, the text and what a look means too. Do not add locks or checks to it, and do not decide what it may want: give it everything code knows, on the text and in `sofar`. Bold, light, red and amber are only the default looks of a state. Any state in `STATES` can get another, and the key explains it. We build the engine, not the looks. If a page on the web can do it, a taste must be able to: a limit stays only if the two things below need it, or a browser forces it. Two things stay out of its reach, in the frame around it (`wild.mjs`): the line that AI can make mistakes, and the button that brings the plain page back. Rules 10 and 11 are about the plain page. Rules 1 to 7 hold for every page.

## Files

The product is one skill, `skills/so-far/`. It must work alone when copied somewhere else, for any AI that can read files and run Node.

- `SKILL.md`: the rules, and which job to read about. Keep it short.
- `references/`: `write.md`, `refresh.md`, `claims.md`, `readers.md`, `taste.md` (the five jobs) and `format.md` (the files).
- `scripts/lens.mjs`: the command. It also exports everything another script may import.
- `scripts/progress.mjs`: how true each sentence is, on any day. The heart of it.
- `scripts/check.mjs`: story checks that block, and questions that do not.
- `scripts/brief.mjs`: the one-screen brief, and what changed since the last one.
- `scripts/claims.mjs`: checks an update that someone else wrote, claim by claim, with the same rules. `claims-page.mjs` is its page.
- `scripts/files.mjs`: reads the story folder and turns a design page into headings.
- `scripts/inspect.mjs`: a compact digest of a large export.
- `scripts/full-story.mjs`: the full story page, with every reason.
- `scripts/imports.mjs`: CSV, JSON and Jira export conversion, including custom field mappings.
- `scripts/tickets.mjs`: shared status and date rules, ticket validation and writing `tickets.json`.
- `scripts/jira.mjs`: optional read-only Jira Cloud/Server API import.
- `scripts/linear.mjs`: optional Linear API import. Read only.
- `scripts/github.mjs`: optional GitHub Issues API import. Read only.
- `scripts/paragraph.mjs`: the whole project in one paragraph. `paragraph-data.mjs` works out each day, `paragraph-browser.mjs` runs in the page, and `paragraph-style.mjs` is the only stylesheet, apart from the frame in `wild.mjs`.
- `scripts/taste.mjs`: reads and checks `taste.json`, and turns it into the variables that stylesheet uses.
- `scripts/wild.mjs`: the sealed frame around a wild taste, and what its scripts can use.
- `taste.json`: does not exist here on purpose. A fork adds its own, and an update from here never conflicts with it.

Outside the skill:

- `examples/`: one project under way, one finished, an illustrative checkout project, an update to check, and nine tastes.
- `test/`: the tests.
- `eval/`: a comparison with plain AI updates, with its plan, prompts, updates and answers.

Name no AI product, model or tool inside the skill. Say what to do, not which tool to call.

`stateOn`, `over`, `attention`, `progress`, `sentence`, `moments`, `reopened` and `closed` are also copied into the page as text. They may use only each other and `LEVELS`.

## Restraint

Prefer the smallest change that removes a burden from a reader or maintainer.
Delete unnecessary work first. Fix demonstrated problems and leave hypothetical
requirements alone. Share rules when two implementations could disagree about
what is true. Keep tracker-specific behavior in its importer and optional steps
out of the default workflow. Preserve the product’s guarantees as you simplify.
An audit may recommend no changes. Stop when the problem is solved.

## Working here

- Run `node --test`. Then build both examples, open them and click a sentence. The tests do not run the page. After a change to the page, also build it with `examples/tastes/kana`, `examples/tastes/orbit` and `examples/tastes/worlds/city.json`. No dependencies without a reason.
- A new rule about progress needs a test and must leave the examples right.
- Keep raw tracker exports out of the repository. They hold names and email addresses. From a public project, keep only titles, states, dates and the passages a story quotes, and credit it in `examples/NOTICE.md`.
- Format with Prettier and the settings in `.prettierrc.json`. It is not a dependency.
- Stories from work or private projects go in `private/`, which git ignores. Never commit them.
- Say what was not tested.
