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
- `parent`: the epic or parent item it belongs to. `with`: set by an import when a finished ticket has no version of its own and went out with its parent. `shipped` is then the day of the parent.
- `left`: epics or scopes it was moved out of, and when. Leave it out if none.

If the tracker gives no history, use the created date and the date it reached its current state. Tell the person that past days are less exact.

### From any tracker (universal)

Each row needs a stable tracker key. If an import reports a missing key, map the source identifier before continuing. A boolean `closed` or `completed` supplies a state when the status is absent. An explicit current status takes precedence over older history. Pending deployment and `unreleased` take precedence over a planned release date.

`so-far` does not depend on a specific tracker. Any issue tracker, Kanban board, database, spreadsheet, API or export (GitLab, Notion, Asana, Trello, Shortcut, ClickUp, YouTrack, Azure DevOps, Monday, Basecamp, custom internal tools, Jira, Linear, GitHub) works through `tickets.json`.

**Use the least-friction read-only path available** (do not ask the person for a token file or manual export if an earlier step works):

1. **Already-connected read access**: if the environment already has a read integration for the tracker, or an already-authenticated read-only CLI (for example `gh api`, `glab api`, or a Jira/Linear CLI), fetch the project's issues read-only and save them as JSON or `tickets.json`.
2. **Built-in `auto` importers** (below): for GitHub, Jira, or Linear, pass `auto` — GitHub accepts repository and milestone URLs, Jira accepts epic URLs, and Linear takes a team key or project name. Public repositories and public Jira sites can work without credentials.
3. **Any CSV or JSON export**: convert exports automatically, or write `tickets.json` directly:

```sh
node SKILL/scripts/lens.mjs from-csv export.csv [map.json]
node SKILL/scripts/lens.mjs from-json export.json [map.json]
```

These commands write `tickets.json` directly in the current directory. Never redirect their output into it. Map only real stable IDs to `key`. Stop if they are missing.

Both commands auto-detect common field names (`key`/`id`/`iid`/`number`, `title`/`summary`/`name`, `description`/`body`/`notes`/`task_content`, `status`/`state`/`column`/`list`, `assignee`/`owner`, `created`/`updated`/`closed`/`shipped`, Trello `lists`/`cards`, GraphQL `nodes`/`edges`, etc.) and common status words. Map every status to one of the five states (`todo`, `doing`, `review`, `done`, `dropped`) and preserve history and release facts where the tracker has them. Pass an optional `map.json` when a tracker uses custom column names or custom workflow stages:

```json
{
  "fields": { "key": "id", "status": "stage.name", "assigned": "owner", "comments": "Comments" },
  "states": { "Ready for QA": "review", "Won't Fix": "dropped" },
  "urlPrefix": "https://tracker.example/items/",
  "collected": "2026-02-20",
  "unreleased": ["SHOP-7"]
}
```

Supported `fields` keys: `key`, `title`, `text`, `comments`, `status`, `resolution`, `assigned`, `labels`, `created`, `closed`, `updated`, `shipped`, `unreleased`, `url`, `parent`. Dot paths (such as `"stage.name"` or `"fields.System.AssignedTo.displayName"`) and literal dotted keys (such as `"System.State"`) both work. `collected` sets the `collected` date written to `tickets.json` (and fallback date for tickets lacking timestamps). `unreleased` lists tickets whose text says that they are finished but not out, such as “merged, goes out with the next version”. An importer cannot read that, and without it a merged fix counts as out.

4. **Check `tickets.json`** before writing `story.json`:

```sh
node SKILL/scripts/lens.mjs check-tickets tickets.json
```

### Optional built-in importers

For trackers with richer changelog or release metadata, these read-only helpers are also included. All three accept `auto` to reuse existing credentials or public access without prompting:

#### Jira

Fetch an epic directly (public Jira like Apache works with no credentials; private Jira uses `JIRA_API_TOKEN` + optional `JIRA_EMAIL` for Cloud, or a token file):

```sh
node SKILL/scripts/jira.mjs get auto https://your-site.atlassian.net/browse/PROJ-1
node SKILL/scripts/jira.mjs get auto https://your-site.atlassian.net PROJ-1
node SKILL/scripts/jira.mjs list auto https://your-site.atlassian.net
```

You can also pass a JQL query instead of an epic key, or convert saved Jira search JSON files (`expand=changelog`) offline:

```sh
node SKILL/scripts/lens.mjs from-jira https://your-site.atlassian.net search1.json search2.json
# Without a site URL, use a dash to omit links
node SKILL/scripts/lens.mjs from-jira - search1.json
```

#### Linear

Keep any read-only API key in `LINEAR_API_KEY` or a file, never in the chat or in a command:

```sh
node SKILL/scripts/linear.mjs list auto
node SKILL/scripts/linear.mjs get auto "Team key or project name"
```

If projects share a name, pass the project ID or the slug shown by `list`.

Pass a key file path instead of `auto` (or `env`) if the key is in a file. Linear does not know when work was released, so name the launch ticket in `release`, or ask the person what "out" means here.

#### GitHub

Pass `auto` (reuses `GITHUB_TOKEN`, `GH_TOKEN`, or an already-logged-in `gh` CLI, and falls back to public access), `none` (public only), `env`, or a token file path. Accepts `owner/repo` or a full GitHub repo/milestone URL:

```sh
node SKILL/scripts/github.mjs list auto owner/repo
node SKILL/scripts/github.mjs get auto https://github.com/owner/repo/milestone/5
node SKILL/scripts/github.mjs get auto owner/repo --milestone "Milestone name"
```

You can also filter with `--label "Label name"`, or convert saved GitHub API JSON files offline with `node SKILL/scripts/github.mjs from-json issues.json --releases releases.json`. Published GitHub releases matching a milestone (or naming `#123` in release notes) set `shipped`; otherwise name the release issue in `release`.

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
      "yet": "The shop cannot save cards yet, so a repeat order still needs the card.",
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
| `release` | Name only launch tickets whose completion means people have access. They supply missing release dates, but a feature marked `unreleased` or dated in the future still waits. Without launch tickets, `shipped` dates decide |
| `promises` | Every promise the project made, and the `text` of the reason that carries it. Several can share one reason. Third, the ticket in its `makes` that delivers it, or a list of them. Leave it out if no ticket does. `check` refuses a promise that no reason carries |
| `design` | Every heading in `design.md`, with the promise it makes, or `not: ` and why it promises nothing. A top-level document title takes `not: document title`. A heading also speaks for the headings below it, so use `not:` high up only if nothing below promises anything (or map each child heading directly) |
| `text` | One sentence of the paragraph, with its punctuation. In a reason, a short phrase that also makes sense alone |
| `yet` | What the page and the brief say in place of `text` until the promise holds. No dates or numbers |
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
| `was`, `gone` | Earlier wording, and promises given up. Never removed. A promise that `design.md` still makes and the tracker gave up goes in `gone` on the first run too, and its heading in `design` names it. The reply says it was given up |
| `aside` | Every ticket not used above, and why. Use the same few reasons, so they group |
