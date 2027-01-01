---
name: grill-me
description: A relentless interview to sharpen a plan or design.
disable-model-invocation: true
---

Run the dry-run interview: read `.claude/skills/dry-run-interview/SKILL.md` and follow it
exactly, including the standing done-bar in
`.claude/skills/dry-run-interview/DONE-BAR.md`.

One question per turn, each with a `Recommended:` line and a stated basis. Every factual
sentence carries `(user)`, `(verified: <source>)`, or `[assumed: … — if wrong: …]`. Stop
at saturation and emit the plan.
