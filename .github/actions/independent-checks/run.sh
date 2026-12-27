#!/usr/bin/env bash
# Run one workflow step so that every test command in it runs, then fail the step if any of them failed.
#
#   shell: bash .github/actions/independent-checks/run.sh {0}
#
# The runner's own shell stops a step at its first failing command. One round of CI then shows one
# failure for each step, and the next failure costs another round. This script runs the step's script
# with each top-level test command recorded instead of fatal. The step's text does not change.
#
#   test      A line that starts, after any NAME=value words, with `node --test`, `npm run`,
#             `bash scripts/run-` or `bash scripts/test-`. It runs, and a failure is recorded.
#   check     The `test`, `[`, `rg` and `node scripts/check-` lines after a test command are its evidence
#             checks. They run only when that command passed, so a file left by an earlier command is
#             never read as this command's evidence. A failed check is recorded.
#   show      `cat` lines after a test command always run, so a redirected log is printed even when
#             its command failed.
#   blocking  Every other line keeps the runner's behavior and stops the step when it fails: exports,
#             `source`, bootstrap scripts, loops, functions, and any line that already handles its own
#             status with `||`. A `for` loop that holds only evidence checks is the one exception: it is
#             skipped as a whole when its test command failed, and otherwise each check in it records
#             its own failure.
#
# The step's script runs as a child process with the flags the runner uses for a step that names no
# shell, `bash -e`. A step that needs `pipefail` sets it itself, as `scripts/env.sh` does. This parent
# decides the result: a child that stopped early, or one recorded failure, fails the step. Nothing the
# step does to its own exit status, traps or variables can clear a recorded failure. A command ended by
# SIGINT or SIGTERM stops the step at once, so a cancelled job does not start its remaining commands.
#
#   run.sh --plan FILE     print each line's number and kind, then exit
#   run.sh --render FILE   print the script that would run, then exit
set -uo pipefail

mode=run
if [ "${1:-}" = --plan ] || [ "${1:-}" = --render ]
then
	mode=${1#--}
	shift
fi
source_script=${1:?the path of the step script}
if [ ! -r "$source_script" ]
then
	echo "independent checks: cannot read $source_script" >&2
	exit 96
fi

test_pattern='^([A-Za-z_][A-Za-z0-9_]*=("[^"]*"|'"'[^']*'"'|[^ "'"'"']*) +)*(node --test|npm run |bash scripts/run-|bash scripts/test-)'
check_pattern='^(test |\[ |rg |node scripts/check-)'
show_pattern='^cat '
block_open_pattern='^(for|while|until|if|case|select) '
block_close_pattern='^(done|fi|esac)([ ;&|>]|$)'
blank_pattern='^[[:space:]]*(#|$)'

if [[ -n ${LEAN_BRIDGE_CORPUS_PART:-} ]]; then
	# Preserve original line numbers in failures and timings on both runners.
	selected=$(node "${BASH_SOURCE[0]%/*}/../../../scripts/lib/consumer-partition.mjs" "$source_script") || exit 64
	mapfile -t lines <<< "$selected"
else
	mapfile -t lines < "$source_script"
fi
kinds=()
generated=()
counts_test=0
counts_check=0
counts_blocking=0
group_open=no
python_pair="^LEAN_BRIDGE_PYTHON='([^']+)' bash scripts/(run-(fin-late-native|reviewed-subtype-host|checked-record-host|structural-subtype)-ci\.sh) python(311|312)$"

# Quotes that stay open across lines and here-documents put text where a command is expected.
# This script reads lines, so it refuses both instead of guessing.
balanced() {
	local text=$1 stripped
	stripped=${text//\\\"/}
	stripped=${stripped//\\\'/}
	local doubles=${stripped//[^\"]/} singles
	stripped=$(printf '%s' "$stripped" | sed -e 's/"[^"]*"//g')
	singles=${stripped//[^\']/}
	[ $(( ${#doubles} % 2 )) -eq 0 ] && [ $(( ${#singles} % 2 )) -eq 0 ]
}

emit() { generated+=("$1"); }

index=0
total=${#lines[@]}
while [ "$index" -lt "$total" ]
do
	number=$(( index + 1 ))
	first=${lines[index]}
	logical=$first
	# A trailing backslash joins the next line to this command.
	while [[ ${lines[index]} == *\\ ]] && [ $(( index + 1 )) -lt "$total" ]
	do
		index=$(( index + 1 ))
		logical+=$'\n'${lines[index]}
	done
	index=$(( index + 1 ))

	if [[ $first =~ $blank_pattern ]]
	then
		kinds+=("$number blank")
		emit "$logical"
		continue
	fi
	if [[ $logical == *'<<'* ]] || ! balanced "$logical"
	then
		echo "independent checks: line $number holds a here-document or an open quote; this step cannot use the wrapper" >&2
		exit 64
	fi

	# A block runs from its opening line to the first unindented closing word.
	if [[ $first =~ $block_open_pattern ]] && ! [[ $first =~ (^|[ ;])(done|fi|esac)[[:space:]]*$ ]]
	then
		block=("$logical")
		block_numbers=("$number")
		only_checks=yes
		closed=no
		while [ "$index" -lt "$total" ]
		do
			inner=${lines[index]}
			index=$(( index + 1 ))
			block+=("$inner")
			block_numbers+=("$index")
			if [[ $inner =~ $block_close_pattern ]]
			then
				closed=yes
				break
			fi
			trimmed=${inner#"${inner%%[![:space:]]*}"}
			if [[ $inner =~ $blank_pattern ]] || [[ $trimmed == do ]]
			then
				continue
			fi
			# Only plain checks may be recorded one by one: no status handling, no continued line.
			if ! [[ $trimmed =~ $check_pattern ]] || [[ $inner == *'||'* ]] || [[ $inner == *\\ ]]
			then
				only_checks=no
			fi
		done
		if [ "$closed" = no ]
		then
			echo "independent checks: the block that opens on line $number never closes at the start of a line" >&2
			exit 64
		fi
		if [ "$only_checks" = yes ] && [ "$group_open" = yes ] && [[ $first == for\ * ]]
		then
			kinds+=("$number check-block")
			counts_check=$(( counts_check + 1 ))
			emit 'if [ "$__lean_bridge_group" = failed ]'
			emit "then __lean_bridge_check_skipped $number"
			emit 'else'
			# Inside the loop each check records its own failure, so one missing report does not hide the next.
			last=$(( ${#block[@]} - 1 ))
			for position in "${!block[@]}"
			do
				inner=${block[position]}
				indent=${inner%%[![:space:]]*}
				trimmed=${inner#"$indent"}
				if [ "$position" -eq 0 ] || [ "$position" -eq "$last" ] || ! [[ $trimmed =~ $check_pattern ]]
				then
					emit "$inner"
				else
					emit "${indent}if $trimmed"
					emit "${indent}then :"
					emit "${indent}else __lean_bridge_check_failed ${block_numbers[position]} \"\$?\""
					emit "${indent}fi"
				fi
			done
			emit 'fi'
		else
			kinds+=("$number blocking")
			counts_blocking=$(( counts_blocking + 1 ))
			for inner in "${block[@]}"
			do
				emit "$inner"
			done
		fi
		continue
	fi

	handled=no
	# Only the four reviewed suites write disjoint reports and TAP per interpreter.
	# Keep shell syntax out of the pair launcher: pass literal paths, never eval.
	if [[ ${LEAN_BRIDGE_PYTHON_WORKERS:-1} == 2 && $logical =~ $python_pair ]]; then
		interpreter=${BASH_REMATCH[1]}
		suite=${BASH_REMATCH[2]}
		if [[ ${BASH_REMATCH[4]} != 311 || ! ${lines[index]:-} =~ $python_pair || ${BASH_REMATCH[4]} != 312 || ${BASH_REMATCH[2]} != "$suite" ]]; then
			echo "independent checks: unpaired Python command on line $number" >&2
			exit 64
		fi
		printf -v logical 'node %q %q %q %q' "${BASH_SOURCE[0]%/*}/python-pair.mjs" "$suite" "$interpreter" "${BASH_REMATCH[1]}"
		index=$(( index + 1 ))
		kinds+=("$index paired")
	fi
	if [[ $logical == *'||'* ]] || [[ $logical =~ \&[[:space:]]*$ ]]
	then
		handled=yes
	fi
	if [[ $first =~ $test_pattern ]]
	then
		if [ "$handled" = yes ]
		then
			# The line decides what its own failure means. Its evidence checks stay recorded checks.
			kinds+=("$number handled")
			counts_blocking=$(( counts_blocking + 1 ))
			emit "$logical"
			emit '__lean_bridge_group=passed'
		else
			kinds+=("$number test")
			counts_test=$(( counts_test + 1 ))
			emit "__lean_bridge_time start $number"
			emit "if $logical"
			emit "then __lean_bridge_time end $number 0; __lean_bridge_group=passed"
			emit "else __lean_bridge_code=\$?; __lean_bridge_time end $number \"\$__lean_bridge_code\"; __lean_bridge_check_failed $number \"\$__lean_bridge_code\"; __lean_bridge_group=failed"
			emit 'fi'
		fi
		group_open=yes
	elif [ "$group_open" = yes ] && [ "$handled" = no ] && [[ $first =~ $check_pattern ]]
	then
		kinds+=("$number check")
		counts_check=$(( counts_check + 1 ))
		emit 'if [ "$__lean_bridge_group" = failed ]'
		emit "then __lean_bridge_check_skipped $number"
		emit "elif $logical"
		emit 'then :'
		emit "else __lean_bridge_check_failed $number \"\$?\""
		emit 'fi'
	elif [ "$group_open" = yes ] && [ "$handled" = no ] && [[ $first =~ $show_pattern ]]
	then
		kinds+=("$number show")
		emit "if $logical"
		emit 'then :'
		emit "else __lean_bridge_show_failed $number \"\$?\""
		emit 'fi'
	else
		kinds+=("$number blocking")
		counts_blocking=$(( counts_blocking + 1 ))
		emit "$logical"
	fi
done

if [ "$mode" = plan ]
then
	printf '%s\n' "${kinds[@]}"
	exit 0
fi

render() {
	printf 'readonly __lean_bridge_record=%q\n' "$1"
	printf 'readonly __lean_bridge_journal=%q\n' "${journal:-}"
	cat <<'PRELUDE'
__lean_bridge_time() {
	if [ -n "$__lean_bridge_journal" ]; then
		printf '%s %s %s %s\n' "$1" "$2" "$EPOCHREALTIME" "${3:-}" >> "$__lean_bridge_journal"
	fi
}
__lean_bridge_group=passed
__lean_bridge_last_failure=0
__lean_bridge_note() {
	if ! printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$__lean_bridge_record"
	then
		echo "independent checks: cannot write the failure record" >&2
		exit 97
	fi
}
__lean_bridge_check_failed() {
	__lean_bridge_note failed "$1" "$2"
	__lean_bridge_last_failure=$1
	echo "independent checks: line $1 exited $2; continuing with the remaining commands" >&2
	# An interrupt or a termination request ends the step now.
	if [ "$2" = 130 ] || [ "$2" = 143 ]
	then
		exit "$2"
	fi
}
__lean_bridge_check_skipped() {
	__lean_bridge_note skipped "$1" "$__lean_bridge_last_failure"
	echo "independent checks: line $1 not checked because line $__lean_bridge_last_failure failed" >&2
}
__lean_bridge_show_failed() {
	if [ "$__lean_bridge_group" != failed ]
	then
		__lean_bridge_check_failed "$1" "$2"
	fi
}
readonly -f __lean_bridge_note __lean_bridge_check_failed __lean_bridge_check_skipped __lean_bridge_show_failed
PRELUDE
	printf '%s\n' "${generated[@]}"
}

if [ "$mode" = render ]
then
	render /dev/null
	exit 0
fi

if ! env --default-signal=INT,QUIT true 2>/dev/null
then
	echo "independent checks: this runner's env cannot restore default signals (GNU coreutils 8.32 or later)" >&2
	exit 96
fi
work=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/independent-checks.XXXXXX") || exit 96
record=$work/record
: > "$record" || exit 96
journal=
if [ -n "${LEAN_BRIDGE_CI_TIMINGS:-}" ]; then
	mkdir -p "$LEAN_BRIDGE_CI_TIMINGS" || exit 96
	journal="$work/${work##*/}"
	: > "$journal" || exit 96
fi
render "$record" > "$work/step.sh" || exit 96

echo "independent checks: $counts_test test commands and $counts_check evidence checks record a failure and continue; $counts_blocking other lines stop the step when they fail"

child=
forward() {
	if [ -n "$child" ]
	then
		kill -s "$1" "$child" 2>/dev/null
	fi
}
trap 'forward INT' INT
trap 'forward TERM' TERM
# A shell without job control starts a background command with SIGINT and SIGQUIT ignored, and every
# process below it inherits that. `env` restores both, so the step's commands see the same signals as
# they do under the runner's own shell.
env --default-signal=INT,QUIT bash -e "$work/step.sh" <&0 &
child=$!
if [ -n "$journal" ]; then
	echo "ci-command step=${journal##*/}"
	node "${BASH_SOURCE[0]%/*}/timings.mjs" "$journal" "$LEAN_BRIDGE_CI_TIMINGS" "$child" &
	sampler=$!
fi
while :
do
	status=0
	wait "$child" || status=$?
	if ! kill -0 "$child" 2>/dev/null
	then
		break
	fi
done

if [ -n "$journal" ]; then
	echo done >> "$journal"
	wait "$sampler" || echo "::warning::No command memory samples" >&2
fi
if [ ! -r "$record" ]
then
	echo "independent checks: the failure record is gone" >&2
	exit 98
fi
failed=0
skipped=0
while IFS=$'\t' read -r kind number detail
do
	text=${lines[number - 1]}
	text=${text#"${text%%[![:space:]]*}"}
	text=${text//%/%25}
	case $kind in
		failed)
			failed=$(( failed + 1 ))
			echo "::error title=Check failed::line $number exited $detail: $text"
			;;
		skipped)
			skipped=$(( skipped + 1 ))
			echo "::notice title=Check not run::line $number was not checked because line $detail failed: $text"
			;;
		*)
			echo "independent checks: the failure record holds an unknown entry" >&2
			exit 98
			;;
	esac
done < "$record"

if [ "$status" -ne 0 ]
then
	echo "independent checks: the step stopped with exit status $status after $failed recorded failures" >&2
	exit "$status"
fi
if [ "$failed" -ne 0 ]
then
	echo "independent checks: $failed failures were recorded and $skipped evidence checks were not run" >&2
	exit 1
fi
if [ "$skipped" -ne 0 ]
then
	echo "independent checks: evidence checks were skipped without a recorded failure" >&2
	exit 98
fi
exit 0
