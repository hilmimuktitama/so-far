# Does it beat a plain AI summary?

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
