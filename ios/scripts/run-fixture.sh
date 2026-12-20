#!/bin/bash
# Run the fixture's sweep on a connected iPhone, then report on it.
#   TEAM=<team id> ios/scripts/run-fixture.sh [device-udid] [testPlanted|testClean]
# Build output and results go under ~/Library/Caches/responsivelint-ios (CACHE to change). Set RL_SIZES=device to skip the simulated sizes (faster).
# Never uses a simulator.
set -euo pipefail
cd "$(dirname "$0")/../Fixture"
device="${1:-${DEVICE:-}}"
only="${2:-}"
[[ -n "$device" ]] || device="$(xcrun devicectl list devices 2>/dev/null | awk '/iPhone/ && /connected|available/ { for (i=1;i<=NF;i++) if ($i ~ /^[0-9A-F]+-[0-9A-F]+$/) print $i }' | head -1)"
[[ -n "$device" ]] || { echo "Connect and unlock an iPhone, or pass its UDID." >&2; exit 1; }
[[ -n "${TEAM:-}" ]] || { echo "Set TEAM to your Apple development team id." >&2; exit 1; }
cache="${CACHE:-$HOME/Library/Caches/responsivelint-ios}"
result="$cache/results/fixture-$(date +%Y%m%d-%H%M%S).xcresult"
mkdir -p "$cache/results"
args=(-project RLFixture.xcodeproj -scheme RLFixture -destination "platform=iOS,id=$device"
  -derivedDataPath "$cache/derived" -clonedSourcePackagesDirPath "$cache/spm"
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration -resultBundlePath "$result"
  DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic)
[[ -n "${RL_BUNDLE_PREFIX:-}" ]] && args+=("RL_BUNDLE_PREFIX=$RL_BUNDLE_PREFIX")
[[ -n "$only" ]] && args+=(-only-testing:"RLFixtureUITests/FixtureSweep/$only")
TEST_RUNNER_RL_SIZES="${RL_SIZES:-}" xcodebuild "${args[@]}" test 2>&1 | grep -E "error:|unlock|Test Case|BUILD|TEST|ResponsiveLint:|XCTAssert|failed" || true
echo "Result: $result"
node ../../bin/responsivelint.mjs ios "$result" --json "${result%.xcresult}.json" --html "${result%.xcresult}.html" || true
