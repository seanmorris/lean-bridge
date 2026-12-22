/** @file Install both CPAN archives offline and run a caller on each supported Perl. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { installCpanArchive } from "../../../src/release/cpan-install.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { checkedRecordPerlConfigurations, probeCheckedRecordPerl } from "../../../tests/helpers/checked-record-perl-install.mjs";
import { copiedCleanEnvironment, runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";

const interpreters = JSON.parse(process.env.LEAN_BRIDGE_PERLS);
assert.equal(interpreters.length, checkedRecordPerlConfigurations.length);
const rows = [];
const name = process.argv[4] ?? "intervals";
assert.ok(["intervals", "bounds"].includes(name));
const bounds = name === "bounds";
const moduleName = bounds ? "Bounds" : "Intervals";
const title = bounds ? "Check a seat index" : "Check an interval before using it";
const guide = (await readFile("docs/consume/perl.md", "utf8"))
	.split("### " + title + "\n")[1].split("\n### ")[0]
	.split("\x60\x60\x60perl\n").slice(1).map(block => block.split("\x60\x60\x60")[0]);
assert.equal(guide.length, bounds ? 1 : 2);
for(const route of process.argv[3] && process.argv[3] !== "both" ? [process.argv[3]] : ["ordinary", "reviewed"])
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, name, "release");
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(release, "package-set-receipt.json") });
	const archives = ["runtime", "component"].map(role => {
		const pkg = receipt.packages.find(p => p.role === role && p.ecosystem === "cpan");
		assert.equal(pkg.artifacts.length, 1);
		return pkg.artifacts[0];
	});
	const caller = await readFile(new URL(name + ".pl", import.meta.url), "utf8");
	const slots = bounds ? route === "reviewed"
		? ["seatCount", "seatIndex", "dayIndex", "rowSize", "position"]
		: ["seats", "index", "weekday", "seats", "offset"]
		: [route === "reviewed" ? "interval" : "value"];
	for(const [index, perl] of interpreters.entries())
	{
		const root = await mkdtemp(join(tmpdir(), "cpan-consumer-"));
		try
		{
			const configuration = checkedRecordPerlConfigurations[index];
			const probe = await probeCheckedRecordPerl(configuration, perl, root);
			const prefix = join(root, "prefix"), moved = join(root, "moved");
			for(const archive of archives) await installCpanArchive({
				archive: join(release, archive.path)
				, workingRoot: root
				, prefix
				, perl
				, mode: "prebuilt-only"
				, environment: { HOME: root, PATH: "/usr/bin:/bin", TMPDIR: root, LEAN_NUM_THREADS: "1" }
			});
			await rename(prefix, moved);
			const env = { ...copiedCleanEnvironment, PERL5LIB: join(moved, "lib/perl5"), LEAN_NUM_THREADS: "1" };
			const run = async args => {
				const { stdout, stderr } = await runCopied(perl, args, root, env);
				assert.equal(stderr, "");
				return stdout.trim();
			};
			const pm = await run(["-MLeanBridge::" + moduleName, "-e", `print $INC{"LeanBridge/${moduleName}.pm"}`]);
			assert.ok(pm.startsWith(moved + "/"));
			const pod = await run(["-CO", "-MPod::Simple::Text", "-e", "Pod::Simple::Text->new->parse_file(shift)", pm]);
			if(bounds)
			{
				assert.ok(pod.includes("seat($" + slots[0] + ", $" + slots[1] + ")"));
				assert.ok(pod.includes(slots[1] + " is below " + slots[0]));
				assert.ok(pod.includes(slots[2] + " is below 7"));
			}
			else
			{
				assert.ok(pod.includes("width($" + slots[0] + ")"));
				assert.ok(pod.includes("Building " + slots[0] + " with Intervals.make"));
				for(const theorem of ["ordered", "accepts", "keeps", "distance"]) assert.ok(pod.includes("Intervals." + theorem));
			}
			const tap = await run(["-e", caller, ...slots]);
			assert.doesNotMatch(tap, /^not ok/mu);
			assert.match(tap, bounds ? /1\.\.33$/u : /1\.\.21$/u);
			const output = [];
			for(const example of guide) output.push(await run(["-e", example]));
			assert.deepEqual(output, bounds ? ["validation.fin\n5"] : ["7\n17", "interval.reversed: rows.1.0.hi"]);
			rows.push({
				route
				, archives
				, ...probe
				, ...(bounds ? { slots } : { slot: slots[0] })
				, podSha256: sha256(pod)
				, callerSha256: sha256(caller)
				, tapSha256: sha256(tap)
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
