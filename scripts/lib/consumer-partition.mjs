/** @file Select whole suites, including their evidence checks, without renumbering timing records. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const groups = {
	python: [["bash scripts/bootstrap-rust-ci.sh", "test -s build/type-corpus/python.json"]]
	, "c-family": [
		["LEAN_BRIDGE_DEPENDENT_FIN_PROFILES=", "mkdir -p build/native-fin-replies"]
		, ["LEAN_BRIDGE_CHECKED_RECORD_PROFILES=", "LEAN_BRIDGE_CPP_VARIANT_TEST="]
	]
	, ruby: [["LEAN_BRIDGE_OWNED_NATIVE_TEST=1 node --test --test-concurrency=1 tests/owned-ruby-runtime", "LEAN_BRIDGE_RUBY_COMPOUND_TEST="]]
};

/**
 * Keep common setup in both shells. End each span before the next suite.
 *
 * @param lines - Original shell lines.
 * @param profile - Selected consumer.
 * @param part - Main or extra runner.
 */
export function partitionCorpus(lines, profile, part)
{
	assert.ok(Object.hasOwn(groups, profile) && ["main", "extra"].includes(part));
	const boundary = prefix => {
		const matches = lines.flatMap((line, i) => line.startsWith(prefix) ? [i] : []);
		assert.equal(matches.length, 1, prefix);
		return matches[0];
	};
	const common = boundary("source scripts/env.sh");
	const extra = new Set();
	for(const [start, stop] of groups[profile])
	{
		const first = boundary(start), end = boundary(stop);
		assert.ok(first > common && first < end);
		for(let i = first; i < end; i++) extra.add(i);
	}
	return lines.map((line, i) => i <= common || extra.has(i) === (part === "extra") ? line : "");
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
{
	const { GITHUB_EVENT_NAME, LEAN_BRIDGE_CI_PROFILE: profile, LEAN_BRIDGE_CORPUS_PART: part } = process.env;
	assert.equal(GITHUB_EVENT_NAME, "workflow_dispatch");
	assert.ok(["python", "c-family"].includes(profile));
	const lines = readFileSync(process.argv[2], "utf8").split("\n");
	process.stdout.write(partitionCorpus(lines, profile, part).join("\n"));
}
