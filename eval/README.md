# Does it beat a plain AI summary?

**No.** In two runs, one capable model gave readers the right answer every time with a plain prompt, 176 of 176, even on a project of 99 tickets. so-far gave 167 of 176. Nobody was told that something worked when it did not, whichever way the update was written.

So the case for so-far is not a more accurate update. It is what stays after reading one: a sentence that opens down to its tickets and quotes, any earlier day, and the AI's judgement calls laid out for a reader to overrule. This comparison did not measure any of that. In a [third run](#the-third-run-can-it-check-an-update), so-far checked updates by others, and found all 32 planted mistakes. So did a plain prompt.

The plan below was committed before any update was written. The results are added after it, whatever they say.

## Plan

**Question.** After reading one update, does a newcomer know which parts of a project people can use today?

**Projects.** Six invented ones in [`projects.mjs`](projects.mjs), 65 tickets and 28 promises in all, 15 usable and 13 not. Each has traps that real trackers have: work that is closed but not out, a release date in the future, a feature that was released and switched off, a ticket that only prepares the way, a promise with no ticket, a bug that stops everyone and a bug that only annoys. The answers were written with the projects, before any update.

**Three ways to write the update.** The same AI model writes all of them from the same export and design document.

| | What the AI gets |
|---|---|
| Plain | "Write a short update for someone new" |
| Rules | The same, plus the rules of so-far in prose: closed is not released, groundwork does not count, and so on |
| so-far | The skill, with its checker and page |

*Rules* is there because it is the fair rival. If it does as well, the code adds nothing to the answer.

**Two rounds each.** 36 updates.

**Readers.** A fresh AI session reads one update for each project, without the tracker, the answers or how it was written. For each promise it says whether people can do it today: yes, no, or the update does not say. No reader sees the same project twice.

**Measures.**
1. False yes: the reader believes that people can use something they cannot. This is the harm so-far is meant to prevent.
2. Correct answers out of 56 for each way.
3. Words in the update.

**Limits known in advance.** The projects, the answers and the skill come from the same side, so this is a check and not independent proof. AI readers are not people. The same model writes and reads.

## Results, 28 December 2026

| | Correct | False yes | False no | Not said | Median words |
|---|---|---|---|---|---|
| Plain | 56 of 56 | 0 of 26 | 0 of 30 | 0 | 100 |
| Rules | 55 of 56 | 0 of 26 | 0 of 30 | 1 | 99 |
| so-far | 53 of 56 | 0 of 26 | 0 of 30 | 3 | 134 |

Every answer is in [`results.csv`](results.csv) and every update in [`updates/`](updates). The two prompts capped an update at 100 words and so-far has its own limits, so the word counts are not a fair race.

**What this says.** The traps did not catch a capable model on projects of about eleven tickets. The claim that a plain AI summary guesses at progress is not supported at this size. The difference of three answers is too small to rank the three ways.

**What it does not say.** It did not test a hundred tickets, a weaker model, a refresh weeks later, or whether a reader can trace a sentence to its ticket. Those are where so-far should earn its place, and none of them is shown yet.

## What it found in so-far

All three misses were in so-far's own wording, not in what it had worked out. The run also showed a way to get a false yes. These were changed after the run, and readers have not tried the new wording.

1. **Bold without its key.** When part of a plain sentence was available, the brief dropped the line that explains bold. A reader then answered "not said" for two things that were bold. The line now stays.
2. **Light without a reason.** Work that was built and not out, or simply not started, had no line of its own. It has one now.
3. **A merged fix gave the bold back.** If a ticket said in its text that its fix was not out yet, the import still counted it as out. Both sessions that met this noticed it and worked around it. The importer can now be told, and the checker asks.

## Run it again

```sh
node eval/projects.mjs <folder>                     # the exports and design documents to give to a writer
node eval/score.mjs packets <updates> <packets>     # what each reader gets
node eval/score.mjs results <updates> <packets>     # after each reader wrote answers.json
```

The writers and readers were fresh sessions of one model. Each plain or rules session wrote the six updates of its round, and each so-far session wrote three. The exact prompts are in [`prompts.md`](prompts.md).

# The second run

## Plan

so-far changed after the first run, so the first six projects cannot test the change: they shaped it. This plan was committed before any update was written.

**What changed.** A sentence that does not hold yet now says so in words, instead of only being light.

**Projects.** Three new invented ones in [`projects-2.mjs`](projects-2.mjs), with 30 promises, 15 usable and 15 not. Two have 22 tickets. One has 99 tickets and 16 promises, to see whether size makes a plain summary miss things. The answers were written first.

**Two ways.** Plain and so-far, with the same prompts as before. *Rules* is left out, because it did as well as plain. The plain prompt may now use 200 words instead of 100, so that sixteen promises fit. so-far keeps its own limits.

**Two rounds each**, by fresh sessions: 12 updates. **Eight readers**, so two for each update: 120 answers for each way.

**Measures**, as before: false yes, correct answers, words. Each is given for each project too, because the large one is the new question.

**What would count.** If so-far has fewer correct answers than plain again, or more false yes, the change did not work. A gap of one or two answers says nothing.

**Same limits.** One side wrote the projects, the answers and the skill. AI readers are not people. One model writes and reads.

## Results, 28 December 2026

| | Correct | False yes | False no | Not said | Median words |
|---|---|---|---|---|---|
| Plain | 120 of 120 | 0 of 60 | 0 of 60 | 0 | 198.5 |
| so-far | 114 of 120 | 0 of 60 | 0 of 60 | 6 | 156 |

| Project | Tickets | Plain | so-far |
|---|---|---|---|
| Hotel | 22 | 28 of 28 | 24 of 28 |
| School | 22 | 28 of 28 | 26 of 28 |
| City | 99 | 64 of 64 | 64 of 64 |

Every answer is in [`results-2.csv`](results-2.csv) and every update in [`updates-2/`](updates-2).

**By the plan, the change did not work:** so-far had fewer correct answers again. Two things are worth keeping apart.

- The mistake it was made for did not come back. No reader was unsure about a promise that does not hold yet (0 of 60), or about whether bold means available.
- A different one took its place. The six misses are three sentences, each read by two readers. When so-far joined promises, it dropped half of one: "ask for a late checkout" without "and get the answer in the app", and "write to teachers" without the answer. The plain updates kept both halves.

**Size did not separate them.** The plain prompt missed nothing among 99 tickets, not even a serious problem under a dull title. Our guess that a plain summary starts to miss things at that size was wrong for this model.

**Not a fair race on length.** The plain prompt could use 200 words and used nearly all of them. so-far was shorter on the small projects and longer on the large one.

## What it found in so-far

Changed after the run. Readers have not tried these.

1. **Half a promise.** The checker now asks, for each sentence that joins promises, whether it still says all of each one.
2. **Promises that were given up.** Both sessions found that the reply never mentioned them, and added the line by hand. It now has a line of its own.
3. **Release dates.** Work that is built and waits for a known day now names the day.

Still open, from the same sessions: nothing points out a ticket that is closed and released while its comment says that it is switched off or only for staff. Both sessions caught those by reading. The checker's questions are also too many on a large export.

# The third run: can it check an update?

The first two runs say that so-far does not write a better update. This one asks if it can check one. This plan was committed before any check was run.

**Updates.** The six plain updates of the second run, which were all right. [`mistakes.mjs`](mistakes.mjs) plants 32 mistakes in them: features that are not out, wrong days, wrong numbers, "some" in place of "every", made-up reasons and details.

**Two ways to check**, by the same model, from the same export and design document.

- Plain: "Check this update against the export, and list every part that the tracker contradicts or does not support."
- so-far: the skill, with its checker. What it marks as wrong, out of date or without a ticket counts as found.

Each update is checked once in each way, by fresh sessions that do three updates each.

**Measures.** Mistakes found, out of 32. False alarms: words marked although they are right. A few sums and sentences became doubtful because of a planted mistake, and count for nothing either way. They are listed in the file.

**What would count.** The plain way is strong, so finding as many mistakes is not a win for so-far. Fewer found, or more false alarms, is a loss.

**Limits.** The same projects were used in the second run, and so-far learned from that run to ask about tickets with words such as "trial" or "switched off". One side planted the mistakes and wrote the skill.

## Results, 28 December 2026

| | Mistakes found | False alarms |
|---|---|---|
| Plain | 32 of 32 | 0 |
| so-far | 32 of 32 | 0 |

Every answer is in [`results-mistakes.csv`](results-mistakes.csv), and what each session wrote is in [`checks/`](checks).

**A tie, so by the plan this is not a win.** A capable model asked in one line to check an update also finds everything, at this size. So-far's check is as good, and leaves more behind: every claim stands marked in the text of the update, with its tickets, quotes and judgement calls one touch away, and code compares the days, states and counts. We have not tested whether that helps a person.

**Not tested here:** updates that were right when they were written and are out of date now. so-far says which ones those are, because it works out both days. The unit tests cover it, and this run did not.

## What it found in so-far

Changed after the run. The saved checks give the same score with the changes.

1. Short words made no sense alone in the reply. It now says what they are about.
2. A month without a day, a release that broke later, and "four are not available" could not be expressed. They can now.
3. The digest of a large export did not show release dates that are still to come. It does now.
