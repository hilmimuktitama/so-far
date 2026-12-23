# Already

**The whole project lives in one paragraph. The bold parts are true.**

Already reads the tracker a team has and shows the project as a short written story.
Each sentence gets heavier as it becomes true. Click one to see why.

```
tracker ──> tickets.json ──┐
            (facts)        ├──> lens.mjs ──> the story, or one paragraph
AI agent ─> story.json ────┘    (progress)
            (meaning)
```

## Try it

Node 26, no dependencies.

```sh
node paragraph.mjs examples/finished/tickets.json examples/finished/story.json
node lens.mjs view examples/in-progress/tickets.json examples/in-progress/story.json
node --test
```

The first writes `paragraph.html`, the second `story.html`. Open them in a browser.
Both examples are real projects from the public Apache Kafka tracker. Already has no link to Apache.

## Read next

- [NORTHSTAR.md](NORTHSTAR.md): what this is for, and how we know it works
- [AGENTS.md](AGENTS.md): the idea and the rules, for anyone changing this repository
- [WRITING.md](WRITING.md): how an agent turns a tracker into a story
