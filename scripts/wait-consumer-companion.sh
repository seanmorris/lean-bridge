#!/usr/bin/env bash
# Wait within the original job budget. A successful upload alone cannot
# establish that the companion's evidence checks and final steps passed.
set -euo pipefail
case "$LEAN_BRIDGE_CI_PROFILE" in
	python|c-family) ;;
	*) exit 64 ;;
esac
export COMPANION_NAME="Native consumer ($LEAN_BRIDGE_CI_PROFILE) (companion)"
endpoint="repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100"
while true; do
	status=$(gh api --paginate "$endpoint" | jq -r '.jobs[] | select(.name == env.COMPANION_NAME) | (.conclusion // .status)')
	case "$status" in
		success) exit 0 ;;
		queued|waiting|pending|in_progress) sleep 30 ;;
		*) echo "::error::$COMPANION_NAME returned ${status:-no result}" >&2; exit 1 ;;
	esac
done
