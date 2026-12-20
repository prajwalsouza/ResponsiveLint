# For AI agents

Start with [llms.txt](../llms.txt). The skills in
[agents/skills](../agents/skills) are short guides an agent loads when it needs them:

| Skill | Load it to |
| --- | --- |
| [responsivelint](../agents/skills/responsivelint/SKILL.md) | Run a check and read the report |
| [responsivelint-fix](../agents/skills/responsivelint-fix/SKILL.md) | Work through a report and pick the right fix skill |
| [responsivelint-fix-overlap](../agents/skills/responsivelint-fix-overlap/SKILL.md) | Fix `text-overlap` |
| [responsivelint-fix-cramped-text](../agents/skills/responsivelint-fix-cramped-text/SKILL.md) | Fix `squashed-text`, `clipped-text` and `width-outlier` |
| [responsivelint-fix-overflow](../agents/skills/responsivelint-fix-overflow/SKILL.md) | Fix `page-overflow` |
| [responsivelint-fix-controls](../agents/skills/responsivelint-fix-controls/SKILL.md) | Fix `hidden-control` and `disappears-in-band` |
| [responsivelint-fix-spacing](../agents/skills/responsivelint-fix-spacing/SKILL.md) | Fix `text-past-padding`, `off-center-text`, `near-miss-alignment`, `uneven-spacing`, `proximity`, `off-scale-spacing` and `inconsistent-pair-gap` |
| [responsivelint-fix-text-growth](../agents/skills/responsivelint-fix-text-growth/SKILL.md) | Fix `larger-text`, `text-spacing`, `longer-text` and `combined-stress` |
| [responsivelint-fix-scroll-edges](../agents/skills/responsivelint-fix-scroll-edges/SKILL.md) | Fix `more-items`, `list-overflow`, `empty-list`, `scroll-fade` and `last-item-covered` |
| [responsivelint-fix-icons](../agents/skills/responsivelint-fix-icons/SKILL.md) | Fix `icon-size-inconsistency` and `icon-misaligned` |
| [responsivelint-fix-touch](../agents/skills/responsivelint-fix-touch/SKILL.md) | Fix `small-tap-target` and `tap-padding-in-layout` |
| [responsivelint-fix-insets](../agents/skills/responsivelint-fix-insets/SKILL.md) | Fix `under-safe-area` and `under-keyboard` |
| [responsivelint-fix-contrast](../agents/skills/responsivelint-fix-contrast/SKILL.md) | Fix `low-contrast` |

Every finding names its fix skill, so an agent loads only what the report needs. The skills also ship in the
npm package, in `node_modules/responsivelint/agents/skills/`. To install them, copy the folders into your
project's `.claude/skills/` or `.agents/skills/`, one folder per skill:

```sh
cp -R node_modules/responsivelint/agents/skills/* .claude/skills/
```

For a website, run with `--json report.json`. The top-level `widths`, `states` and `timing` say what was checked and how. Each state lists the clicks that reach it in `actions`. Each finding has:

| Field | Meaning |
| --- | --- |
| `rule`, `severity`, `confidence` | What was found and how sure the check is |
| `elements` | The element: a CSS selector in `key` and its visible `text` |
| `bands`, `states` | The widths in pixels and the states (clicks) where it happens |
| `measured`, `expected` | What was measured; for sweep rules, the same element at nearby widths |
| `why` | Why it is a problem |
| `tries` | The usual causes and their fixes, most likely first, ordered by what was measured |
| `skill` | The fix skill: `name`, `file` in the package, `url` |
| `guide`, `suppress` | The rule guide, and the attribute that silences the rule when a layout is intended |
| `replay` | How to reproduce it from zero: load `url` at `startWidth` with `storage`, do the clicks in `actions`, then set `width` |
