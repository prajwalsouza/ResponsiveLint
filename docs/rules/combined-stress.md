# combined-stress: Breaks only when changes combine

## What it finds

A problem that appears only when two or more stress changes happen together: for example 150% text and pseudo-translated text, or text spacing and 50 list items. Each change alone is fine. Real use stacks changes like these: a person with a larger text size reads the German page.

It is reported only with `--combine pairs`, `all` or `smart`. With the default (`--combine one`) each change is tried on its own. `variant.parts` lists the changes, `variant.label` names them ("150% text + pseudo-translated text"), and `underlying` gives the problem (clipped-text, text-overlap, ...). Replay repeats every change.

A problem that one change causes on its own is reported under that change (`larger-text`, `longer-text`, ...), never here.

## How to fix it

See [`responsivelint-fix-text-growth`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-text-growth/SKILL.md). The element usually has room for one change but not two: a fixed width, `white-space: nowrap` or a fixed height that is just large enough. Let it grow or wrap, then test the combination again.

## When it is intended

Add `data-rl-ignore="combined-stress"` to the element.
