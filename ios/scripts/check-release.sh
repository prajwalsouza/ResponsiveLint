#!/usr/bin/env bash
# Check for Debug-only code in ResponsiveLintHost. Build the package for iOS in Release and
# Debug, then searches the built objects for the private accessibility library, its symbols and the host types.
# Release must contain none of them; Debug must contain at least two (so the search itself is known to work).
# Usage: ios/scripts/check-release.sh   (OUT=<dir> for the build folder; needs Xcode, no device)
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${OUT:-$HOME/Library/Caches/responsivelint-ios/release-check}"
needles=(libAccessibility _AXSSetAutomationEnabled _AXSApplicationAccessibilitySetEnabled HostContainer RL_CAPTURE)
# Isolate this run from old objects, even when OUT is reused.
mkdir -p "$out"
out="$(cd "$out" && mktemp -d "$PWD/build.XXXXXX")"
trap 'rm -rf -- "$out"' EXIT
status=0
for config in Release Debug; do
  (cd "$root" && xcodebuild -quiet -scheme ResponsiveLintHost -destination 'generic/platform=iOS' -configuration "$config" \
    -derivedDataPath "$out" build)
  objects=()
  while IFS= read -r -d '' f; do objects+=("$f"); done < <(find "$out/Build" -path "*$config-iphoneos*" \( -name 'ResponsiveLintHost.o' -o -name 'SelfCapture.o' -o -name 'ResponsiveLintHost*.o' \) -print0)
  if [[ ${#objects[@]} -eq 0 ]]; then echo "$config: no ResponsiveLintHost objects found under $out"; exit 2; fi
  found=()
  for n in "${needles[@]}"; do
    for o in "${objects[@]}"; do if strings -a "$o" | grep -F "$n" >/dev/null; then found+=("$n"); break; fi; done
  done
  if [[ $config == Release ]]; then
    if [[ ${#found[@]} -gt 0 ]]; then echo "FAIL Release contains: ${found[*]}"; status=1; else echo "ok   Release contains none of: ${needles[*]}"; fi
  else
    if [[ ${#found[@]} -lt 2 ]]; then echo "FAIL Debug should contain the capture code (found: ${found[*]:-none}); the search is not working"; status=1; else echo "ok   Debug contains: ${found[*]}"; fi
  fi
done
exit $status
