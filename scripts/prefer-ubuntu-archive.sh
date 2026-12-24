#!/usr/bin/env bash
set -euo pipefail
readonly mirrors=${LEAN_BRIDGE_APT_MIRRORS:-/etc/apt/apt-mirrors.txt}
# Give archive.ubuntu.com entries the first priority and keep every other entry, in its original
# priority order, behind them. Only lines of the form URL or URL<TAB>priority:N are understood.
prefer_archive()
{
	if [[ ! -f $mirrors ]]
	then
		echo "::warning::$mirrors is missing; the second attempt keeps the configured apt sources"
		return 0
	fi
	local preferred status=0
	# shellcheck disable=SC2016 # the quoted text is an awk program
	preferred=$(timeout --kill-after=2 10 awk '
		function fail(code) { bad = code; exit }
		/^[[:space:]]*$/ { next }
		$0 !~ /^https?:\/\/[^[:space:]]+(\tpriority:[0-9]+)?$/ { fail(3) }
		{
			split($0, field, "\t"); url = field[1]
			rank = field[2] == "" ? 1000000 + NR : substr(field[2], 10) + 0
			if(url ~ /^https?:\/\/archive\.ubuntu\.com\//) archive[++archives] = url
			else { other[++others] = url; order[others] = rank * 1000000 + NR }
		}
		END {
			if(bad) exit bad
			if(!archives) exit 4
			for(i = 2; i <= others; i++)
				for(j = i; j > 1 && order[j - 1] > order[j]; j--)
				{ swap = order[j]; order[j] = order[j - 1]; order[j - 1] = swap; swap = other[j]; other[j] = other[j - 1]; other[j - 1] = swap }
			for(i = 1; i <= archives; i++) printf "%s\tpriority:1\n", archive[i]
			for(i = 1; i <= others; i++) printf "%s\tpriority:%d\n", other[i], i + 1
		}' "$mirrors") || status=$?
	case "$status" in
		0) printf '%s\n' "$preferred" | sudo -n timeout --kill-after=2 10 tee "$mirrors" > /dev/null
			echo "Preferred archive.ubuntu.com in $mirrors";;
		3) echo "::warning::$mirrors has an unexpected entry; the second attempt keeps it unchanged";;
		4) echo "::warning::$mirrors names no archive.ubuntu.com mirror; the second attempt keeps it unchanged";;
		*) echo "::error::reading $mirrors failed with $status" >&2; return 1;;
	esac
}
prefer_archive
