# Four historical stories

AI can make mistakes. These examples ask what someone could do, or what observers could establish, by a specific date. They do not describe present conditions. [Sources and reuse terms](../NOTICE.md#historical-showcase) travel with the examples.

Run from the repository root, replacing `coast` with `yellowstone`, `dean` or `kafka` as needed.

```sh
node skills/so-far/scripts/lens.mjs finish examples/showcase/coast
node --test test/showcase.test.mjs
```

Open the generated `paragraph.html` in that folder. Under More, move through the history or append a date such as `#2024-03-06` to the page URL. The page shows the last recorded change on or before that date. Click a sentence, a reason and then its evidence to reach the source.

## What to look for

- **[Two stretches of the England Coast Path](coast/story.json)** · 6 March 2024. New access rights took effect from [Hunstanton to Sutton Bridge](https://www.gov.uk/government/collections/king-charles-iii-england-coast-path-hunstanton-to-sutton-bridge) that day. The last section of [Cremyll to Kingswear](https://www.gov.uk/government/collections/england-coast-path-cremyll-to-kingswear) was approved that same day, but rights there began on 17 December 2025. The question concerns statutory access along each stretch, not whether any existing footpath was walkable. HSB and CKW are Natural England's route prefixes. Review marks partial approval in Devon (six reports approved by January 2021). Full approval starts the establishment phase.
- **[Yellowstone after the flood](yellowstone/story.json)** · 20 October 2022. The [park timeline](https://www.nps.gov/yell/planyourvisit/flood-recovery.htm) records the south loop reopening on 22 June and the northeast road on 15 October. The north road admitted staff on 1 July. Visitors had to wait until 30 October for the temporary route. Record keys are the dates of specific timeline entries, unique within this selection. The staff milestone is completed groundwork with no public release. [Contemporary notices](https://www.nps.gov/yell/learn/news/220613.htm) give the restrictions.
- **[Beavers in the Forest of Dean](dean/story.json)** · 11 September 2018. The [proposal](https://www.gov.uk/government/news/environment-secretary-backs-release-of-beavers-in-forest-of-dean) describes an intended benefit. The [release report](https://www.gov.uk/government/news/beavers-arrive-in-the-forest-of-dean) confirms a pair, and [observations of the first dams](https://deframedia.blog.gov.uk/2018/09/11/forest-of-dean-beavers-build-their-first-dams/) confirm water retention. Neither establishes lower flood risk in Lydbrook. The monitoring question stays open. Keys are publication URL slugs. The observation date is the report date, not a guess at when the dams were built.
- **[Kafka controller membership](kafka/story.json)** · 6 November 2024. [Kafka 3.9](https://kafka.apache.org/39/operations/kraft/) supported changing a dynamic quorum. [Kafka 4.0](https://kafka.apache.org/40/operations/kraft/) still ruled out converting a static one. [Kafka 4.1](https://kafka.apache.org/41/operations/kraft/) added that upgrade. Keys and dates follow the [release catalogue](https://kafka.apache.org/community/downloads/). This covers two released capabilities, not the broader [95-ticket story](../finished/story.json). The two histories use different evidence and must not be combined.

## Limits of the benchmark

These are hand-curated milestone records, not exports from issue trackers. The links identify the evidence. The keys are source identifiers within each dataset. The collected field represents the historical cutoff, not a live retrieval. At the first snapshot, each documented objective starts pending unless there is already evidence of progress. The flood cut both northern roads, the 2017 plan anticipated dams, and the 3.9 guide explicitly deferred conversion. These are interpreted states, not dates of internal work assignments. Links point to the eventual record and may include later information. A release means public access, a documented observation or a released capability, depending on the question. No project-wide design or complete source archive is included. Empty text fields are deliberate.

The tests compare specific sentences with expected answers on either side of the milestones. This checks the mapping and the renderer. It cannot establish reader comprehension or independent model accuracy. For a blind trial, withhold the story, answer key and later records, including later updates on linked pages. The interactive page contains the entire timeline even when opened at an earlier date.
