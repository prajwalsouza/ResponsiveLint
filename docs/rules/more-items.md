# more-items: Breaks with more items

## What it finds

A problem that appears only when a list holds a different number of items than the page shows: 0, 1, 3, 50 or 500. ResponsiveLint clones real items in its own copy of the page, never the reader's. Lists are found by role and tag, and by three or more siblings with the same structure and size. `variant.amount` gives the count, and `underlying` gives the problem it causes (text-overlap, page-overflow, list-overflow, scroll-fade, last-item-covered, empty-list).

Emptying a list in the page skips your app's own empty-state logic, so 0-item findings are notes.

## How to fix it

See [`responsivelint-fix-scroll-edges`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-scroll-edges/SKILL.md).

## When it is intended

Add `data-rl-ignore="more-items"` to a list whose length is fixed.
