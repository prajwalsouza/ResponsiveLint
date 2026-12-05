# longer-text: Breaks with longer text

## What it finds

A problem that appears only when text is longer than the page's own text. ResponsiveLint grows the text in its own copy of the page, never the reader's, in three ways:

- **Pseudo-translation:** text becomes accented and bracketed, and grows the way translations from English usually grow. Up to 5 characters grow by 200%, 6–10 by 100%, 11–20 by 80%, 21–70 by 40% and longer text by 30%. Text marked `translate="no"`, code, `kbd`, `pre`, `time`, numbers, dates and `aria-hidden` text are left alone.
- **The longest sibling:** items of a list (repeated siblings with the same structure) are data-driven, so each item gets the longest text that any item holds at the same place. Text fields are filled to their `maxlength`, or with a long value.
- **Extreme:** double the translation growth, or the longest sibling's text twice. These findings are graded `info`.

`variant.amount` says how much growth the element took, for example `+40%`.

## How to fix it

Let the element grow or wrap. A row of tabs or chips should wrap, scroll or move extra items into a menu. A clamped or ellipsized label needs its full text reachable. See [`responsivelint-fix-text-growth`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-text-growth/SKILL.md).

## When it is intended

Add `data-rl-ignore="longer-text"` to text that is never translated and never longer, or mark it `translate="no"`.
