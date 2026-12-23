/** @file Install both CPAN archives offline and run a caller on each supported Perl. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { installCpanArchive } from "../../../src/release/cpan-install.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { checkedRecordPerlConfigurations, probeCheckedRecordPerl } from "../../../tests/helpers/checked-record-perl-install.mjs";
import { copiedCleanEnvironment, runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";
import { cpanXsMode } from "./cpan-xs.mjs";

const interpreters = JSON.parse(process.env.LEAN_BRIDGE_PERLS);
assert.equal(interpreters.length, checkedRecordPerlConfigurations.length);
const rows = [];
const name = process.argv[4] ?? "intervals";
const audit = process.argv[5];
if(audit !== undefined) assert.ok(checkedRecordPerlConfigurations.includes(audit));
const checkOwnership = (pod, slot, expected) => {
	const calls = [...pod.matchAll(/^ +LeanBridge::\w+::(\w+)\((.*)\)$/gmu)];
	const checks = [...pod.matchAll(/^ +LeanBridge::\w+::InputChecks::(\w+)\((.*)\)$/gmu)];
	assert.equal(checks.length, expected);
	assert.deepEqual(checks.map(m => m.slice(1)), calls.filter(m => m[2]).map(m => m.slice(1)));
	assert.ok(pod.includes("InputChecks::retain_ticket($" + slot + ")"));
	assert.ok(pod.includes("extend a borrow"));
};
const examples = {
	workshop: {
		title: "Keep a worker inside its host binding", async: true
		, ordinary: ["box", "visit"], reviewed: ["box", "visit"]
		, client: "../../../tests/fixtures/perl-host-workers/public.pl"
		, result: "Generated Perl Future and Cursor APIs preserved objects and failures, demand, reentry and scoped cancellation"
		, expected: () => ["42\nsame object"]
		, check: (pod, [box, visit], route) => {
			assert.ok(pod.includes("Workshop::relay($" + box + ", $" + visit + ")"));
			assert.ok(pod.includes("Workshop::update($box, $value)"));
			assert.ok(pod.includes("Workshop::boxes($box, $fail)"));
			assert.ok(pod.includes("Workshop::io_boxes($box)"));
			const flat = pod.replace(/\s+/gu, " ");
			assert.ok(flat.includes("Returns a Future. Call get"));
			assert.ok(flat.includes("an empty list means the stream has ended."));
			assert.ok(flat.includes("Read the declared error with payload."));
			assert.ok(flat.includes("The Future can report a Lean IO error."));
			assert.equal(flat.includes("Pass the box to the Perl callback"), route === "reviewed");
		}
	}
	, counting: {
		title: "Tell an empty item from the end of a stream", tests: 11
		, ordinary: ["at_error"], reviewed: ["at_error"]
		, expected: () => ["item\nitem\nend"]
		, check: (pod, [slot], route) => {
			assert.ok(pod.includes("Counting::numbers($" + slot + ")"));
			assert.ok(pod.includes("Counting::units($n)"));
			const flat = pod.replace(/\s+/gu, " ");
			assert.ok(flat.includes("One item can be undef."));
			assert.equal(flat.includes("Count from zero, stopping before three."), route === "reviewed");
		}
	}
	, timers: {
		title: "Tell a failed task from an error it returns", async: true, tests: 18
		, ordinary: ["n"], reviewed: ["n"]
		, expected: () => ["Could not start: refused\nReturned: bad data"]
		, check: (pod, [slot], route) => {
			assert.ok(pod.includes("Timers::later($" + slot + ")"));
			assert.ok(pod.includes("Timers::start_checked($reject_start, $reject_value, $v)"));
			const flat = pod.replace(/\s+/gu, " ");
			assert.ok(flat.includes("Returns a Future. Call get"));
			assert.ok(flat.includes("Read the declared error with payload."));
			assert.ok(flat.includes("an empty list means the stream has ended."));
			assert.equal(flat.includes("Triple the input after a short delay."), route === "reviewed");
		}
	}
	, retained: {
		title: "Pass a callback to a Lean worker", async: true, tests: 66
		, ordinary: ["s", "f"], reviewed: ["s", "f"]
		, client: "../../../tests/fixtures/perl-retained-tasks/installed.t"
		, expected: () => ["go!!"]
		, check: (pod, [value, callback], route) => {
			assert.ok(pod.includes("Retained::repeat_call($" + value + ", $" + callback + ")"));
			assert.ok(pod.includes("Retained::recover($f, $n)"));
			const flat = pod.replace(/\s+/gu, " ");
			assert.ok(flat.includes("Returns a Future. Call get"));
			const methods = pod.split(/^ +LeanBridge::Retained::/gmu);
			const warning = "The Future can report a Lean IO error.";
			assert.ok(methods.find(section => section.startsWith("repeat_call(")).replace(/\s+/gu, " ").includes(warning));
			assert.ok(!methods.find(section => section.startsWith("recover(")).replace(/\s+/gu, " ").includes(warning));
			assert.equal(flat.includes("Apply the same Perl function twice, passing its first reply into the second call."), route === "reviewed");
		}
	}
	, intervals: {
		title: "Check an interval before using it", tests: 21
		, ordinary: ["value"], reviewed: ["interval"]
		, expected: () => ["7\n17", "interval.reversed: rows.1.0.hi"]
		, check: (pod, [slot]) => {
			assert.ok(pod.includes("width($" + slot + ")"));
			assert.ok(pod.includes("Building " + slot + " with Intervals.make"));
			for(const theorem of ["ordered", "accepts", "keeps", "distance"]) assert.ok(pod.includes("Intervals." + theorem));
		}
	}
	, bounds: {
		title: "Check a seat index", tests: 33
		, ordinary: ["seats", "index", "weekday", "seats", "offset"]
		, reviewed: ["seatCount", "seatIndex", "dayIndex", "rowSize", "position"]
		, expected: () => ["validation.fin\n5"]
		, check: (pod, [seats, index, day]) => {
			assert.ok(pod.includes("seat($" + seats + ", $" + index + ")"));
			assert.ok(pod.includes(index + " is below " + seats));
			assert.ok(pod.includes(day + " is below 7"));
		}
	}
	, parties: {
		title: "Save a group size before adding a guide", tests: 25
		, ordinary: ["groupSize", "bookings", "guests"]
		, reviewed: ["headCount", "groups", "visitors"]
		, expected: slots => ["4\n4", "validation.rejected: " + slots[1] + ".1.1"]
		, check: (pod, [count, bookings, guests]) => {
			assert.ok(pod.includes("guests($" + count + ")"));
			assert.ok(pod.includes("rows($" + bookings + ")"));
			assert.ok(pod.includes(guests + " must be accepted by Parties.withGuide"));
		}
	}
	, transfer: {
		title: "Check a ticket before handing it off", tests: 17
		, ordinary: ["ticket"], reviewed: ["arg0"]
		, expected: () => ["42\nclosed\n42"]
		, check: (pod, [slot]) => {
			checkOwnership(pod, slot, 25);
			assert.ok(pod.includes("takes ownership of " + slot));
		}
	}
	, borrow: {
		title: "Can I transfer a borrowed ticket?", tests: 21
		, ordinary: ["ticket"], reviewed: ["owner0"]
		, expected: () => ["Cannot transfer a view.\nView expired.\n42"]
		, check: (pod, [slot]) => {
			checkOwnership(pod, slot, 26);
			assert.ok(pod.includes("Keep " + slot + " open while using the borrowed result."));
		}
	}
	, recursive: {
		title: "Check a tree before saving it", tests: 15
		, ordinary: ["value", "left", "right"]
		, reviewed: ["value0", "value0", "value1"]
		, expected: () => ["Cycle detected\n0\n1"]
		, check: (pod, [one, left, right]) => {
			assert.ok(pod.includes("Checked::try_tree($" + one + ")"));
			assert.ok(pod.includes("Checked::try_join_trees($" + left + ", $" + right + ")"));
			assert.ok(!pod.includes("Checked::try_empty("));
		}
	}
	, mutualcheckedrecords: {
		title: "Check a rule inside a nested record", tests: 16
		, ordinary: ["value", "values"], reviewed: ["value0", "value0"]
		, expected: ([slot]) => [slot + ".next.value.more.packet.mode: below 3\n41\n42"]
		, check: (pod, [one, many]) => {
			for(const fn of ["first", "second", "echo", "groups", "echo_groups"])
			{
				const slot = fn.endsWith("groups") ? many : one;
				assert.ok(pod.includes("Checked::try_" + fn + "($" + slot + ")"));
				assert.ok(pod.includes("Checked::call_" + fn + "($inputs)"));
			}
			assert.ok(pod.replace(/\s+/gu, " ").includes("Editing the original cannot change the saved inputs."));
		}
	}
	, callbacksubtypes: {
		title: "Find out why a callback failed", tests: 25
		, ordinary: ["callback", "_seed"], reviewed: ["handler", "seed"]
		, expected: () => ["validation.callback.recovery\n2", "validation.closure.argument: 0.1.value"]
		, check: (pod, [handler, seed]) => {
			for(const ns of ["", "InputChecks::", "Checked::"])
				for(const fn of ["call_host", "call_host_container", "call_host_mixed"])
					assert.ok(pod.includes("Callbacksubtypes::" + ns + fn + "($" + handler + ")"));
			assert.ok(pod.includes("Lean: CallbackSubtypes.callHost (CallbackSubtypes.lean:"));
			assert.ok(pod.includes("make_closure($" + seed + ")"));
			assert.ok(pod.includes("$closure->call_checked($arg0, $arg1)"));
			assert.ok(pod.includes("Close it when finished."));
		}
	}
};
assert.ok(Object.hasOwn(examples, name));
const spec = examples[name];
const deps = spec.async ? process.env.LEAN_BRIDGE_PERL_TASK_DEPS : undefined;
if(spec.async) assert.ok(deps, "Set LEAN_BRIDGE_PERL_TASK_DEPS for Future and IO::Async");
const moduleName = name[0].toUpperCase() + name.slice(1);
const guide = (await readFile("docs/consume/perl.md", "utf8"))
	.split("### " + spec.title + "\n")[1].split("\n### ")[0]
	.split("\x60\x60\x60perl\n").slice(1).map(block => block.split("\x60\x60\x60")[0]);
for(const route of process.argv[3] && process.argv[3] !== "both" ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, name, "release");
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(release, "package-set-receipt.json") });
	const component = receipt.packages.find(p => p.ecosystem === "cpan" && p.role === "component");
	const { bindingIrSha256 } = receipt.profiles.find(p => p.id === component.profile);
	const archives = ["runtime", "component"].map(role => {
		const pkg = receipt.packages.find(p => p.role === role && p.ecosystem === "cpan");
		assert.equal(pkg.artifacts.length, 1);
		return pkg.artifacts[0];
	});
	// The historical rejection audit must still use its prebuilt copies.
	const mode = audit ? "prebuilt-only" : cpanXsMode(archives.map(item => join(release, item.path)));
	const caller = await readFile(new URL(spec.client ?? name + ".pl", import.meta.url), "utf8");
	const slots = spec[route];
	for(const [index, perl] of interpreters.entries())
	{
		const configuration = checkedRecordPerlConfigurations[index];
		if(audit && audit !== configuration) continue;
		const root = await mkdtemp(join(tmpdir(), "cpan-consumer-"));
		try
		{
			const probe = await probeCheckedRecordPerl(configuration, perl, root);
			const prefix = join(root, "prefix"), moved = join(root, "moved");
			for(const archive of archives) await installCpanArchive({
				archive: join(release, archive.path)
				, workingRoot: root
				, prefix
				, perl
				, mode
				, environment: {
					HOME: root, PATH: "/usr/bin:/bin", TMPDIR: root
					, LEAN_NUM_THREADS: "1"
					, ...deps ? { PERL5LIB: deps } : {} }
			});
			await rename(prefix, moved);
			const env = { ...copiedCleanEnvironment, LEAN_NUM_THREADS: "1"
				, PERL5LIB: [join(moved, "lib/perl5"), deps].filter(Boolean).join(":") };
			const run = async args => {
				const { stdout, stderr } = await runCopied(perl, args, root, env);
				assert.equal(stderr, "");
				return stdout.trim();
			};
			// Resolve the installed module as data, before any caller loads its XS.
			const locate = 'for (@INC) { next if ref; my $f = "$_/$ARGV[0]"; if (-f $f) { print $f; last } }';
			const pm = await run(["-e", locate, "LeanBridge/" + moduleName + ".pm"]);
			assert.ok(pm.startsWith(moved + "/"));
			const pod = await run(["-CO", "-MPod::Simple::Text", "-e", "Pod::Simple::Text->new->parse_file(shift)", pm]);
			spec.check(pod, slots, route);
			await writeFile(join(root, "consumer.pl"), caller);
			const tap = await run(["consumer.pl", ...slots]);
			assert.doesNotMatch(tap, /^not ok/mu);
			if(spec.result) assert.equal(tap, spec.result);
			else
			{
				assert.equal(tap.split("\n").at(-1), "1.." + spec.tests);
				assert.equal(tap.match(/^ok \d+\b/gmu)?.length, spec.tests);
				assert.doesNotMatch(tap, /^ok \d+.*#\s*(skip|todo)\b/gimu);
			}
			const output = [];
			for(const example of guide) output.push(await run(["-e", example]));
			assert.deepEqual(output, spec.expected(slots));
			rows.push({
				route
				, archives
				, ...probe
				, ...(name === "intervals" ? { slot: slots[0] } : { slots })
				, podSha256: sha256(pod)
				, callerSha256: sha256(caller)
				, ...audit ? { audit: { tap, receiptSha256: result.receiptSha256 } }
					: { receiptSha256: result.receiptSha256, bindingIrSha256, xsInstallMode: mode }
				, ...spec.result ? { result: tap } : { tapSha256: sha256(tap) }
				, guideSha256: guide.map(code => sha256(code))
				, output });
			console.error(route, configuration, "ok");
		}
		finally
		{
			await rm(root, { recursive: true, force: true });
		}
	}
}
console.log(JSON.stringify(rows, null, 2));
