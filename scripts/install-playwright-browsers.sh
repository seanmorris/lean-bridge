#!/usr/bin/env bash
# Install Playwright's system dependencies and browsers inside a CI step's 20-minute limit.
# apt's idle timeout never fires on a slow but live mirror, so every phase has its own deadline.
# Each long phase runs as the leader of a new session and process group. At its deadline the group
# gets SIGTERM, then SIGKILL, and the phase ends only when no member of that group is still running,
# so a descendant that ignores SIGTERM cannot outlive it. Dependencies install as root through
# non-interactive sudo; browsers download as the invoking user into that user's normal cache.
# After a failed dependency attempt dpkg is recovered and archive.ubuntu.com becomes the preferred
# entry of the runner's mirror list (apt tries the lowest priority number first). Release files,
# the security suite and package signatures stay as configured.
set -euo pipefail
self=$(realpath "${BASH_SOURCE[0]}")

# Is any process of this group executing? Zombies have finished and are ignored.
group_running()
{
	local stat rest state pgrp
	for stat in /proc/[0-9]*/stat
	do
		# A process can exit between the glob and the read.
		{ read -r rest < "$stat"; } 2> /dev/null || continue
		rest=${rest##*) }
		read -r state _ pgrp _ <<< "$rest"
		[[ $pgrp == "$1" && $state != Z ]] && return 0
	done
	return 1
}

# A phase runs while its leader executes or any member of its group does. The leader counts on its
# own until it is a zombie, because it joins its new group only once setsid has run. Its pid cannot
# be reused before it is reaped.
phase_running()
{
	local rest state
	if { read -r rest < "/proc/$1/stat"; } 2> /dev/null
	then
		rest=${rest##*) }
		read -r state _ <<< "$rest"
		[[ $state != Z ]] && return 0
	fi
	group_running "$1"
}

# Poll until an elapsed-time deadline, including time spent polling and being scheduled.
await_group()
{
	local deadline=$(( SECONDS + $2 ))
	while (( SECONDS < deadline ))
	do
		phase_running "$1" || return 0
		sleep 0.1
	done
	! phase_running "$1"
}

# supervise LIMIT GRACE COMMAND...: exit with the command's status, or 124 after its deadline.
supervise()
{
	local limit=$1 grace=$2 pid status=0
	shift 2
	setsid "$@" &
	pid=$!
	if ! await_group "$pid" "$limit"
	then
		status=124
		kill -TERM -- "-$pid" 2> /dev/null || :
		await_group "$pid" "$grace" || :
	fi
	# Descendants may outlive the leader, so the whole group is always stopped.
	kill -KILL -- "-$pid" 2> /dev/null || :
	if ! await_group "$pid" 5
	then
		echo "::error::process group $pid still has running members after SIGKILL" >&2
		return 1
	fi
	if (( status == 0 ))
	then
		wait "$pid" || status=$?
	else
		wait "$pid" || :
	fi
	return "$status"
}

if [[ ${1:-} == --supervise ]]
then
	shift
	supervise "$@"
	exit
fi

# Phase limits in seconds: two dependency attempts, kill grace, dpkg recovery, browsers, verification.
# Only tests override them; workflows must use the defaults.
read -r deps_first deps_second grace recover_limit browser_limit verify_limit extra \
	<<< "${LEAN_BRIDGE_PLAYWRIGHT_LIMITS:-300 330 30 120 180 60}"
for limit in "$deps_first" "$deps_second" "$grace" "$recover_limit" "$browser_limit" "$verify_limit"
do
	[[ $limit =~ ^[1-9][0-9]*$ ]] || { echo "invalid Playwright phase limit: '$limit'" >&2; exit 2; }
done
[[ -z ${extra:-} ]] || { echo "too many Playwright phase limits" >&2; exit 2; }
root=$(cd "$(dirname "$self")/.." && pwd)
readonly cli="$root/node_modules/playwright/cli.js"
node=$(command -v node)
(( $# > 0 )) || { echo "usage: $0 chromium|firefox|webkit..." >&2; exit 2; }
for engine in "$@"
do
	case "$engine" in chromium|firefox|webkit) ;; *) echo "unknown Playwright engine: $engine" >&2; exit 2;; esac
done
[[ -f $cli ]] || { echo "pinned Playwright CLI is missing: $cli" >&2; exit 2; }

as_root()
{
	sudo -n "$BASH" "$self" --supervise "$@"
}

first=0
as_root "$deps_first" "$grace" "$node" "$cli" install-deps "$@" || first=$?
if (( first != 0 ))
then
	echo "::warning::Playwright dependency installation attempt 1 exited with $first; retrying once"
	as_root "$recover_limit" 10 dpkg --configure -a
	bash "$root/scripts/prefer-ubuntu-archive.sh"
	second=0
	as_root "$deps_second" "$grace" "$node" "$cli" install-deps "$@" || second=$?
	if (( second != 0 ))
	then
		echo "::error::Playwright dependency installation failed: attempt 1 exited with $first, attempt 2 with $second"
		exit 1
	fi
fi
supervise "$browser_limit" "$grace" "$node" "$cli" install "$@"
timeout --kill-after=5 "$verify_limit" "$node" "$root/scripts/verify-playwright-browsers.mjs" "$@"
