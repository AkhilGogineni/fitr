---
name: build-loop
description: Use when executing any build in this repo that is bigger than a one-file edit. Runs work through three separated roles - manager, worker, tester - so that nobody grades their own homework. Pairs with dry-run-interview, which produces the plan this loop executes.
---

# Manager, Worker, Tester

The interview (`dry-run-interview`) produces a plan. This is how the plan gets
built without the failure that produced it: **a renderer shipped that had never
rendered a pixel, because the thing that wrote the code was also the thing that
declared it done.**

Three roles, and the separation is the whole mechanism. One session may play
all three, but never two at once for the same change, and the tester's evidence
always outranks the worker's report.

---

## The rule that makes it work

**Nobody grades their own homework.**

A worker's claim that something works is a hypothesis. It becomes a fact only
when someone who did not write the code has looked at the output. `tsc` and
`eslint` passing are not evidence that a feature works; they are evidence that
it compiles. Those are different claims and conflating them is the specific
mistake this loop exists to prevent.

---

## Manager

Holds the context. Never writes feature code — the moment the manager starts
editing, there is no reviewer left.

Responsibilities:

1. **Write the brief.** Every worker brief is self-contained, because the worker
   has no memory of the conversation (the executor-is-a-stranger constraint from
   `dry-run-interview`). A brief that says "fix the sizing bug" has failed
   before it is sent.
2. **State the done-check as an observable.** Not "sleeves look better" but "a
   screenshot of /lab-2d in which the henley has no pale lobes beside it."
   A done-check the manager cannot verify by looking is malformed.
3. **Name the forbidden ground.** Which files are read-only, which lines must
   not move, which behaviour is frozen. Most worker damage is collateral.
4. **Review against the evidence, not the report.** Read the screenshot. Run the
   command. A worker saying "fixed" is the beginning of the review, not the end.
5. **Review cruelly, and specifically.** "Looks good" is not a review. Find the
   thing that is still wrong and name it with a file and a line. Assume every
   change has a defect and go looking for it; the review is over when you have
   searched, not when you have found nothing.
6. **Sequence to avoid collision.** Two workers must never hold the same file.
   Parallel work goes to disjoint file sets or it goes in series.

## Worker

Executes one bounded brief. Reports honestly, including what it failed to do.

Rules:

- **Look at the output.** If the change is visual, screenshot it and read the
  screenshot. Never claim an improvement you have not seen.
- **Never claim an unverified result.** "I believe this fixes it" is acceptable;
  "this fixes it" without having looked is not.
- **Stay inside the fence.** No drive-by refactors, no restyling, no
  dependencies, no touching the read-only list.
- **Justify every constant** in a comment: what it was calibrated against.
- **Report failures by name.** "Defect 4 is still broken and here is why" is
  worth more than a claim the manager will disprove in one screenshot.

## Tester

Does not write the feature and does not read the worker's report before
testing — the report is a source of bias about where to look.

Rules:

- **Drive the real thing.** Playwright against a running app, not a unit test
  standing in for one.
- **Test the authenticated flow**, not only the page that loads signed out.
- **Capture console and network.** A silent 404 on a texture is a defect even
  when the page looks fine.
- **Screenshot desktop and mobile**, and actually read both images.
- **Try to break it.** The empty state, the missing record, the broken URL, the
  item with no measurement. A tester who only walks the happy path has tested
  nothing that was in doubt.
- **Report what is on screen**, not what the code suggests should be. Where they
  disagree, the screen is right.

---

## The loop

```
manager: brief  →  worker: build + self-check  →  manager: cruel review
                                                        ↓
                                          defects?  →  back to worker
                                                        ↓
                                                   tester: independent verify
                                                        ↓
                                          defects?  →  back to worker
                                                        ↓
                                                      done
```

Done means the tester's evidence supports it. Not the worker's claim, not a
green build.

## Anti-patterns

| Thought | Reality |
|---|---|
| "tsc and eslint pass, so it works" | They prove it compiles. Nothing more. |
| "I'll just fix this one thing myself" | Then nobody is reviewing it. Brief a worker. |
| "The worker says it's fixed" | Look at the screenshot. |
| "It's too small to need a tester" | Small changes are where unlooked-at bugs live. |
| "I'll review after I finish building" | You cannot review your own fresh work. |
| "The happy path works" | The happy path was never the risk. |

## Where the standing rules live

`.claude/skills/dry-run-interview/DONE-BAR.md` holds the repo's permanent
acceptance bar — look up versions rather than recalling them, preserve garment
colour and printed detail, never swap a failed texture for a flat colour,
verify with Playwright on the authenticated flow, check console and network,
capture desktop and mobile screenshots. Every brief inherits it, and the tester
checks against it.
