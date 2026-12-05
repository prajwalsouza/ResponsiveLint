# empty-list: An empty list leaves a blank area

## What it finds

With 0 items (the `more-items` variant), a list keeps a height of 60 px or more and shows nothing. It is a note, because ResponsiveLint empties the list itself, and your app may show an empty state from its own data.

## How to fix it

Show an empty state in the list's place: a sentence and the action that adds the first item. Let a fixed-height list shrink when it is empty. See [`responsivelint-fix-scroll-edges`](https://github.com/prajwalsouza/ResponsiveLint/blob/main/agents/skills/responsivelint-fix-scroll-edges/SKILL.md).

## When it is intended

Add `data-rl-ignore="empty-list"`.
