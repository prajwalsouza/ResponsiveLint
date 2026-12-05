# Fixing findings

ResponsiveLint always suggests fixes: every finding lists the causes to try, ordered by what was measured ("Measured: the box is 26 px tall and its text needs 97 px."), a fix skill for coding agents, and a replay that shows it.

`--fix` goes further. It is off by default, and the fixer is a separate module (`responsivelint/fix`) that is loaded only when you ask for it.

| Level | What it does | Changes your files |
| --- | --- | --- |
| (default) | Suggestions, fix skills and replay. | no |
| `--fix suggest` | Tries fix recipes for each finding, verifies them, and writes each verified fix as a patch with before and after screenshots to `.responsivelint/fixes/` (`fixes.md` summarises them). | no |
| `--fix approve` | The same, then shows each patch and applies only those you approve. `--approvals file.json` (`{"approve": ["<finding id>", ...]}`) approves without asking, for agents and CI. | approved patches only |
| `--fix auto` | Applies every verified patch. Needs a clean git tree, or `--fix-force`. | yes |

Applied patches are backed up to `.responsivelint/fixes/backup/` first, and nothing is ever committed. `responsivelint fix report.json --fix suggest` works on a saved report without checking again.

## How a fix is verified

For each finding, the fixer opens it as replay does: the same state, width and stress change. It then:

1. Reads which rules in the page's own stylesheets set the element's size and layout.
2. Tries each recipe by editing the winning rule itself in ResponsiveLint's own copy of the page. What is tested is exactly what the patch would change, including other elements that share the rule.
3. Checks the page again at the finding's widths and 5 more across the range, with the stress change and without it. A fix is kept only if the finding is gone, nothing new appears, and no text now runs out of its box.

The first recipe that passes is proposed. Recipes never hide or shrink text: no `display: none`, no smaller font size, no `overflow: visible` on a box that cuts text.

## Web recipes

| Cause | Fix |
| --- | --- |
| A box with a fixed `height` cuts or spills its text | `height` becomes `min-height` |
| A flex row that does not wrap squeezes or cuts text | `flex-wrap: wrap` on the row, or let a `nowrap` neighbour wrap, or let a neighbour with a fixed `min-width` shrink |
| A fixed `width` runs past the window | `width: X` becomes `max-width: X` on a block, or `max-width: 100%` with `box-sizing: border-box` |
| `overflow-wrap: anywhere` or `word-break: break-all` splits words | keep words whole, or `min-width: min-content` in a flex or grid parent |

## Where patches can go

The patch is written against the source file when the target is a folder (or `--fix-root` names it for a dev server), and the rule is found in the file exactly as the browser read it. Otherwise, for example with built or minified CSS, Tailwind classes, CSS-in-JS or inline styles, the fixer gives a CSS override to place by hand.

## Limits

- **What verification covers.** It checks the finding's own state and stress change, plus the page without the change, at 5 to 8 widths. It does not check every state or every combination of changes. Run the check again after applying.
- **What "passes" means.** A fix that breaks no rule but looks wrong still passes. Use approve mode and the screenshots.
- **One finding at a time.** Patches are verified one finding at a time, not together.
- **Android.** Compose source patches are designed but not built. Use the Compose suggestions and the fix skills.
