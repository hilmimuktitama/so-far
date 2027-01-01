# so-far

**The whole project lives in one paragraph. Bold works today.**

An AI reads the hundred tickets in your tracker so you read one short story. Click any sentence only if you want to know why.

<div align="center">

https://github.com/user-attachments/assets/ad90fead-26f3-4594-aacc-8e1d42d4c744

</div>

## See it on a real project

Apache Kafka added a way to change the controllers of a running cluster, tracked in [KAFKA-14094](https://issues.apache.org/jira/browse/KAFKA-14094). Its epic closed on 15 August 2024. On that day so-far shows nothing in bold, because none of it was released yet.

| [15 August 2024: closed, and 0 of 6 usable](https://muktitama.com/demos/so-far/kafka.html#2024-08-15) | [12 November 2024: first release, 3 of 6](https://muktitama.com/demos/so-far/kafka.html#2024-11-12) |
|---|---|
| ![Six light sentences on 15 August 2024](docs/example-finished-closed.png) | ![Three bold and three light sentences on 12 November 2024](docs/example-finished-mixed.png) |

**[Open it live](https://muktitama.com/demos/so-far/kafka.html)**, click a sentence, and follow it down to its public tickets. An AI wrote this story from 95 tickets. No Kafka maintainer reviewed it, and this project is not affiliated with or endorsed by The Apache Software Foundation. See [where the examples come from](examples/NOTICE.md).

> [!IMPORTANT]
> **It helps you understand a project. It does not prove that anything is finished.** AI can make mistakes when it reads tickets, and every page says so at the top.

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

The AI writes the sentences, decides which tickets carry each promise, and judges which open problems stop one. It never states progress. From those decisions, plain JavaScript works out what is bold, red or amber on any day, checks quotes word for word, and makes sure that no ticket is left out in silence.

**So the bold is only as good as the AI's judgement.** The page does not hide that. Under *More*, **Judgement calls** lists every open problem that the AI decided does not stop something bold. In the Kafka story there are 14. If you disagree with one, press **What if it does?** and code works the paragraph out again in your view.

**Words change too, not only their weight.** Until a promise holds, its sentence says so: "Guests cannot check out with an express wallet yet." The first comparison with a plain AI summary showed why. All three of so-far's misses came from sentences written as if they were already true, with only the weight to say otherwise.

## Check an update you already have

Paste a status update or an AI summary, and ask: **"Is this update right? Use so-far to check it against this epic."** You get the same text back, with each claim marked: it matches the tickets, it does not, it was right when it was written, or no ticket is behind it. Touch one to see the tickets and quotes. It also lists what the project promised and the update leaves out. [Try it on an invented shop](https://muktitama.com/demos/so-far/update.html).

The AI finds the claims and the tickets. It cannot write that a claim is right: code compares days, states and counts with the rules above. Only for other details, such as a cause or a limit, does the AI judge if a quote says the same, and the page says so.

## What is tested, and what is not

| | |
|---|---|
| The rules and the checker | Automated tests on Node 20, 22 and 24 |
| Does the AI finish the job? | In [240 runs](https://muktitama.com/work/so-far/#one-prompt-benchmark) on invented projects, no bold sentence rested on a ticket without a release |
| Is it better than asking an AI for a plain summary? | [No](eval/README.md), if you only want one accurate update. In two runs a plain prompt got 176 of 176 answers right, and so-far 167. so-far adds the tickets behind each sentence, the history and the judgement calls |
| Does it find mistakes in someone else's update? | [Yes](eval/README.md#the-third-run-can-it-check-an-update), all 32 that we planted in six updates, with no false alarm. A plain prompt found them too, without showing its work in the text |
| Weaker models, several hundred tickets, updates over weeks | Not tested against a plain summary |
| Do people understand it in a minute? | Not tested with people |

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

**Live interactive demos:** [Apache Kafka](https://muktitama.com/demos/so-far/kafka.html), and one invented shop in four looks: [Plain](https://muktitama.com/demos/so-far/checkout.html) · [Kana](https://muktitama.com/demos/so-far/kana.html) · [Balloons](https://muktitama.com/demos/so-far/balloons.html) · [City](https://muktitama.com/demos/so-far/city.html)

Or build one locally:

```sh
node skills/so-far/scripts/lens.mjs paragraph examples/checkout/tickets.json examples/checkout/story.json
```

<details>
<summary>All examples, tastes, and tests</summary>

```sh
# Build the illustrative checkout example with a taste
node skills/so-far/scripts/lens.mjs paragraph examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/book.json

# Build the Kafka snapshots
node skills/so-far/scripts/lens.mjs paragraph examples/finished/tickets.json examples/finished/story.json
node skills/so-far/scripts/lens.mjs paragraph examples/in-progress/tickets.json examples/in-progress/story.json

# Build in a story folder and print the paragraph
node skills/so-far/scripts/lens.mjs finish examples/checkout

# Run tests and story checks. Verification removes its temporary builds.
npm test
npm run check:examples
npm run verify
```

![Illustrative checkout example](docs/example-checkout.png)

</details>

## Read next

- [Why I built so-far](https://muktitama.com/articles/why-i-built-so-far/): the full story and what is still unproven
- [skills/so-far/SKILL.md](skills/so-far/SKILL.md): what the AI follows
- [AGENTS.md](AGENTS.md): the idea and rules for this repository

MIT License. See [LICENSE](LICENSE). Quoted Apache Kafka tickets are not part of it. See [examples/NOTICE.md](examples/NOTICE.md).

Apache Kafka, Apache and Kafka are trademarks of The Apache Software Foundation.
