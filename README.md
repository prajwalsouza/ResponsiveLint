# ResponsiveLint

**Catch layout mistakes before your users see them.** ResponsiveLint checks websites, Android and iPhone at different screen sizes and text sizes. It spots overlapping words, cut-off labels and buttons pushed off screen, then shows you where to look and what to try.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/prajwalsouza/ResponsiveLint/main/docs/images/three-mistakes.png">
  <img alt="A plant shop page changes size. At 720 pixels the menu covers the shop’s name. With bigger text the button cuts off its words. In German the last choice is off the screen. ResponsiveLint outlines each mistake." src="https://raw.githubusercontent.com/prajwalsouza/ResponsiveLint/main/docs/images/three-mistakes.gif">
</picture>

This shop looks right on a phone and on a laptop. The mistakes only show up in between, with bigger text or in another language. Those are easy to miss when you test a few sizes yourself. Here is the first one, as ResponsiveLint reports it:

```text
✖ text-overlap  Text covers other text  high confidence
  element   "House plants"
  where     704–752 px
  why       Two pieces of visible text are drawn in the same place, so neither can be read.
  try       1. The text on top, "House plants" (position: absolute), is taken out of
               the normal layout: place it with flex or grid instead …
```

The page is in [docs/example](https://github.com/prajwalsouza/ResponsiveLint/tree/main/docs/example), so you can try it yourself.

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer. Start your website, then run:

```sh
npx responsivelint http://localhost:5173 --html report.html
```

Open `report.html`. Each finding names the element, shows the sizes where it breaks and lists what to try.

A folder works too: `npx responsivelint ./dist --html report.html`.

> [!TIP]
> If Chromium is missing, install it once: `npx --yes --package=playwright@1.66.1 playwright install chromium`

> [!IMPORTANT]
> The check clicks things to open menus. Use test data.

## What it checks

| | How it looks at your screens | What you need | Guide |
| --- | --- | --- | --- |
| **Websites** | Opens your site in Chromium, tries widths from 320 to 1920 pixels, opens menus and makes text bigger. | A local address or a folder | [Websites](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/websites.md) |
| **Android** | Draws Compose and View screens in a test, with different widths, text sizes and themes. | A unit test. No phone or emulator. | [Android](https://github.com/prajwalsouza/ResponsiveLint/blob/main/android/README.md) |
| **iPhone and iPad** | Runs your SwiftUI or UIKit app, fits it into phone and tablet sizes, and tries bigger text. | A Mac with Xcode, and a phone or simulator | [iPhone](https://github.com/prajwalsouza/ResponsiveLint/blob/main/ios/README.md) |

It looks for mistakes like these:

- **Words you can’t read:** they overlap, get cut off or are squeezed to one word per line.
- **Things you can’t reach:** a button off the screen, a control nobody can see, or a last item stuck under a bar.
- **Layouts that break when something grows:** bigger text, a longer translation or fifty items instead of five.
- **Small things that look wrong:** one odd gap, an icon bigger than its neighbours or a label that isn’t centred.

[See all 31 checks](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/rules/README.md), with examples and ways to fix each one.

## Check an app

Your app’s tests save the measurements. Then one command turns them into a report.

```sh
npx responsivelint android app/build/responsivelint --html report.html
npx responsivelint ios Home.xcresult --html report.html
```

The [Android guide](https://github.com/prajwalsouza/ResponsiveLint/blob/main/android/README.md) and the [iPhone guide](https://github.com/prajwalsouza/ResponsiveLint/blob/main/ios/README.md) show how to write the first test.

## More you can do

- **[See problems in your page.](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/websites.md#use-it-in-the-page)** One script tag outlines them while you work.
- **[Step through the findings.](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/websites.md#replay-a-finding)** Add `--replay` and a browser takes you to each one.
- **[Get fixes that were tested.](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/fix.md)** Add `--fix suggest` for a website. It tries a fix, checks the page again and writes a patch if it helped. Your files stay as they are.
- **[Run it on every push.](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/websites.md#use-in-ci)** A ready workflow for GitHub Actions.
- **[Let your coding agent fix things.](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/agents.md)** Every finding names a short guide the agent can load.

## In GitHub Actions

After you build your site, add this step to your Ubuntu job:

```yaml
- uses: prajwalsouza/ResponsiveLint@v0.3.2
  with:
    target: ./dist
    sizes: '360,720,1280'
    fail-on-findings: 'no'
```

Open the run to see the summary and download **responsivelint-report**. Leave out `sizes` for the usual sweep. Change `no` to `yes` to fail the step on any finding. If your site needs a server, [copy this workflow](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/examples/responsivelint.yml).

## With a coding agent

In Claude Code, install the [guides](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/agents.md) and ask it to check your site:

```text
/plugin marketplace add prajwalsouza/ResponsiveLint
/plugin install responsivelint@responsivelint
```

```text
Check http://localhost:5173 with ResponsiveLint. Show me the first finding,
follow the guide it names, then check the same widths again.
```

## Good to know

- Findings are likely mistakes. You decide whether a layout is right. To silence one on a website, add `data-rl-ignore="rule-name"` to the element.
- A clean report doesn’t mean a perfect layout. ResponsiveLint can miss problems between the sizes it tries and on screens it never opens. Use `--step 1` to try every width.
- On websites it stays on local and test addresses unless you add `--allow-remote`. It blocks requests that change data and skips buttons named things like Delete, Pay or Send. It can’t recognise every risky button, so try it on a test copy of your site. [How it stays safe](https://github.com/prajwalsouza/ResponsiveLint/blob/main/docs/websites.md#ignoring-and-safety).

## Thanks

ResponsiveLint builds on ideas from ReDeCheck (2017), which compares a page’s layout across widths, and from uilint, OverflowLint, ghost-qa, eva-qa, boxy-layout and Crawljax.

[What’s new](https://github.com/prajwalsouza/ResponsiveLint/blob/main/CHANGELOG.md) · [MIT licence](https://github.com/prajwalsouza/ResponsiveLint/blob/main/LICENSE)
