# so-far

**The whole project lives in one paragraph. Bold works today.**

An AI reads the hundred tickets in your tracker so you read one short story. Click any sentence only if you want to know why.

> [!IMPORTANT]
> **Context lens, not proof of completion.** `so-far` helps a person understand project context quickly. It is **not** a proof-of-completion check, release sign-off, or verification audit. AI can make mistakes when reading and mapping tickets, and every generated page says so at the top.

<div align="center">

https://github.com/user-attachments/assets/ad90fead-26f3-4594-aacc-8e1d42d4c744

</div>

## Install & use

Needs Node 20 or newer. Zero dependencies, local files only, and strictly read-only against your tracker.

```sh
npx skills add hilmimuktitama/so-far
```

Then ask your AI (using whatever read access or CSV/JSON export you have for your tracker — Jira, Linear, GitHub, GitLab, Notion, Asana, Trello, Shortcut, or anything else):

- *"Show me `SHOP-1` as a so-far story."*
- *"Refresh the so-far story for `SHOP-1`."*
- *"Style this so-far page with a dark monospace taste."*

It writes `paragraph.html` locally in `so-far/<project>/`.

<details>
<summary>Manual install (without the skills CLI)</summary>

Clone the repo and copy or symlink `skills/so-far` into your agent's skills folder (e.g. `.agents/skills/so-far` or `~/.claude/skills/so-far`), or point any AI directly at the file: *"Follow `skills/so-far/SKILL.md` for `SHOP-1`."*

```sh
git clone https://github.com/hilmimuktitama/so-far.git
```

</details>

## How it works

```
tracker ──> tickets.json ──┐
            (facts)        ├──> lens.mjs ──> paragraph.html
AI agent ─> story.json ────┘    (progress)
            (meaning)
```

The AI writes the story and maps which tickets carry each promise, but it never states progress. Pure JavaScript decides which sentences turn bold, red, or amber, verifies quotes word for word, and accounts for every ticket.

**Example:** a snapshot from the public Apache Kafka Jira ([KAFKA-14094](https://issues.apache.org/jira/browse/KAFKA-14094), `examples/finished/`, 95 tickets read, 32 set aside; not affiliated with Apache or reviewed by a Kafka maintainer) on the day the epic closed ahead of release versus three months later:

| 15 August 2024 (epic closed: 0 of 6 bold) | 12 November 2024 (3 bold, 3 still light) |
|---|---|
| ![Finished Kafka example on 15 August 2024](docs/example-finished-closed.png) | ![Finished Kafka example on 12 November 2024](docs/example-finished-mixed.png) |

## Make it yours

Drop a `taste.json` next to `story.json` (or in `skills/so-far/` for every project) to change fonts, colours, or go wild with custom CSS, scripts, symbols, 3D, and sound.

| [`book`](examples/tastes/book.json) | [`terminal`](examples/tastes/terminal.json) |
|---|---|
| ![Serif font on cream paper](docs/taste-book.png) | ![Monospace font on dark page](docs/taste-terminal.png) |

| [`balloons`](examples/tastes/worlds/balloons.json) | [`city`](examples/tastes/worlds/city.json) |
|---|---|
| ![3D balloons taste](docs/taste-balloons.png) | ![3D city at night taste](docs/taste-city.png) |

<details>
<summary>More example tastes (signs, loud, kana, islands, orbit)</summary>

| [`signs`](examples/tastes/signs.json) | [`kana`](examples/tastes/kana) |
|---|---|
| ![Signs instead of colours](docs/taste-signs.png) | ![3D flipping Japanese characters](docs/taste-kana.png) |

| [`islands`](examples/tastes/islands) | [`orbit`](examples/tastes/orbit) |
|---|---|
| ![Three.js floating islands](docs/taste-islands.png) | ![Solid and glass planets in orbit](docs/taste-orbit.png) |

| [`loud`](examples/tastes/loud) | |
|---|---|
| ![Giant capitals for what works today](docs/taste-loud.png) | |

</details>

Taste decides how a sentence looks, never whether it is true. Tracking staging-only work? Use `looks` in `taste.json` to bold `built` (level 3) instead of waiting for `usable` (level 4), and the key updates automatically. Every wild page keeps an **Effects off** button outside its reach to bring the plain page back. All fields are in [taste.md](skills/so-far/references/taste.md).

## Try it

**Live interactive demos:** [Plain](https://hilmimuktitama.github.io/demos/so-far/checkout.html) · [Kana](https://hilmimuktitama.github.io/demos/so-far/kana.html) · [Balloons](https://hilmimuktitama.github.io/demos/so-far/balloons.html) · [City](https://hilmimuktitama.github.io/demos/so-far/city.html)

Or build one locally:

```sh
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json
```

<details>
<summary>All examples, tastes, and tests</summary>

```sh
# Build the illustrative checkout example with a taste
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/book.json

# Build the Kafka snapshots
node skills/so-far/scripts/paragraph.mjs examples/finished/tickets.json examples/finished/story.json
node skills/so-far/scripts/paragraph.mjs examples/in-progress/tickets.json examples/in-progress/story.json

# Run tests, story checks, and example + taste builds
npm test
npm run check:examples
npm run verify
```

![Illustrative checkout example](docs/example-checkout.png)

</details>

## Read next

- [Why I built so-far](https://hilmimuktitama.github.io/articles/why-i-built-so-far/): the full story and what is still unproven
- [skills/so-far/SKILL.md](skills/so-far/SKILL.md): what the AI follows
- [AGENTS.md](AGENTS.md): the idea and rules for this repository

MIT License. See [LICENSE](LICENSE).
