#!/bin/bash
# In-app capture on a connected iPhone: no UI-test runner, so no extra app slot on a free developer profile.
# The app must link ResponsiveLintHost and have .responsiveLintHost() on its root view (Debug builds).
# For each screen, size and Dynamic Type size, this launches the installed app with RL_CAPTURE, RL_HOST and
# RL_CONTENT_SIZE in its environment, waits, and copies the snapshot the app wrote off the device. The app taps
# nothing; the screen is opened by the app itself, from an environment variable you name (SCREEN_ENV).
#
#   BUNDLE=com.example.app DEVICE=<udid> SCREEN_ENV=APP_ROUTE ios/scripts/capture-app.sh home settings …
#
# Options (environment): OUT (default ~/Library/Caches/responsivelint-ios/capture), SIZES (device,320x568,375x667,390x844,
# 430x932,768x1024,1024x768), CONTENT_SIZES (default,accessibilityExtraLarge), THEMES (light), WAIT (7, seconds),
# SCALE (spacing tokens, e.g. 0,4,8,12,16,24), FOCUS (identifier or placeholder of a text field to focus, or *),
# EXTRA_ENV (more KEY=value pairs for the app, space-separated). Then: responsivelint ios "$OUT" --html report.html
set -euo pipefail
: "${BUNDLE:?Set BUNDLE to the app's bundle id}" "${DEVICE:?Set DEVICE to the iPhone's UDID}"
out="${OUT:-$HOME/Library/Caches/responsivelint-ios/capture}"
sizes="${SIZES:-device,320x568,375x667,390x844,430x932,768x1024,1024x768}"
types="${CONTENT_SIZES:-default,accessibilityExtraLarge}"
themes="${THEMES:-light}"
wait="${WAIT:-7}"
[[ "$wait" =~ ^[0-9]+$ ]] || { echo "WAIT must be whole seconds" >&2; exit 1; }
delay=$(( wait > 2 ? wait - 2 : 0 ))
# Comma lists split without globbing; EXTRA_ENV splits on spaces only.
IFS=, read -ra size_list <<< "$sizes"
IFS=, read -ra type_list <<< "$types"
IFS=, read -ra theme_list <<< "$themes"
read -ra extra_list <<< "${EXTRA_ENV:-}"
screens=("$@")
[[ ${#screens[@]} -gt 0 ]] || screens=(start)
spec() { # WxH -> host spec with that device's safe area and size class
  case "$1" in
    320x568|375x667) echo "w=${1%x*};h=${1#*x};t=20;l=0;b=0;r=0;c=compact" ;;
    390x844) echo "w=390;h=844;t=47;l=0;b=34;r=0;c=compact" ;;
    430x932) echo "w=430;h=932;t=59;l=0;b=34;r=0;c=compact" ;;
    768x1024|1024x768) echo "w=${1%x*};h=${1#*x};t=24;l=0;b=0;r=0;c=regular" ;;
    *) echo "" ;;
  esac
}
slug() { echo "$1" | tr 'A-Z' 'a-z' | sed -E 's/[^a-z0-9.-]+/-/g; s/^-+|-+$//g'; }
mkdir -p "$out"
n=0
for screen in "${screens[@]}"; do
  dir="$out/$(slug "$screen")/start"; mkdir -p "$dir"
  for size in "${size_list[@]}"; do
    for type in "${type_list[@]}"; do
      for theme in "${theme_list[@]}"; do
        host="$(spec "$size")"; [[ -n "$host" ]] && host="$host;a=$theme"
        file="$(slug "$size-$type-$theme")"
        env=(DEVICECTL_CHILD_RL_THEME="$theme" DEVICECTL_CHILD_RL_CAPTURE="screen=$screen;state=start;file=$file;delay=$delay${SCALE:+;scale=$SCALE}${FOCUS:+;focus=$FOCUS}")
        [[ -n "${SCREEN_ENV:-}" ]] && env+=("DEVICECTL_CHILD_$SCREEN_ENV=$screen")
        [[ -n "$host" ]] && env+=("DEVICECTL_CHILD_RL_HOST=$host")
        [[ "$type" != default ]] && env+=("DEVICECTL_CHILD_RL_CONTENT_SIZE=$type")
        for kv in ${extra_list[@]+"${extra_list[@]}"}; do env+=("DEVICECTL_CHILD_$kv"); done
        env "${env[@]}" xcrun devicectl device process launch --terminate-existing --device "$DEVICE" "$BUNDLE" >/dev/null
        sleep "$wait"
        # Heavy routes (and hosted sizes) can write after the fixed wait: poll capture.done, a few seconds more.
        for try in 1 2 3 4 5; do
          ok=1
          xcrun devicectl device copy from --device "$DEVICE" --domain-type appDataContainer --domain-identifier "$BUNDLE" \
            --source "Library/Caches/responsivelint/capture.done" --destination "$dir/.done" >/dev/null 2>&1 \
            && [[ "$(cat "$dir/.done" 2>/dev/null)" == "$file" ]] && break
          ok=0; sleep 2
        done
        rm -f "$dir/.done"
        for ext in json png; do
          [[ $ok == 1 ]] || break
          xcrun devicectl device copy from --device "$DEVICE" --domain-type appDataContainer --domain-identifier "$BUNDLE" \
            --source "Library/Caches/responsivelint/capture.$ext" --destination "$dir/$file.$ext" >/dev/null 2>&1 || ok=0
        done
        if [[ $ok == 1 ]] && grep -Fq "\"$file.png\"" "$dir/$file.json" 2>/dev/null; then n=$((n + 1)); echo "  $screen $size $type $theme"
        else echo "  $screen $size $type $theme: no capture (is ResponsiveLintHost linked, and was WAIT long enough?)" >&2; rm -f "$dir/$file.json" "$dir/$file.png"; fi
      done
    done
  done
done
echo "$n renders in $out"
(( n > 0 )) || exit 1
