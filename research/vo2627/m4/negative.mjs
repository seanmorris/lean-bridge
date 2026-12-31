/**
 * Package mutations on disposable copies. A failed check must never reach
 * the dispatch callback. Original archives and verified installs stay intact.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validatePackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { validateComponentPackageReceipt } from "../../../src/release/component-package-receipt.mjs";
import { validateBindingIr, validateOwnedAggregateBindingIr } from "../../../src/binding-ir/contract.mjs";
import { admitArchive, admitInstalled, admitLegacy } from "./admit.mjs";
import { canonical, digest } from "../m3/common.mjs";

const [base, work, output] = process.argv.slice(2);
const read = path => JSON.parse(readFileSync(path));
const record = route => read(join(base, route + "1", "release.json"));
const ordinary = record("ordinary"), reviewed = record("reviewed");
const refused = [];
let dispatched = 0;
const deny = (label, verify) => {
	assert.throws(() => {
		verify();
		dispatched++;
	}, e => Boolean(e.field || e.code), label);
	refused.push(label);
};
mkdirSync(work);
for(const host of ["node", "c"])
{
	const profile = host === "c" ? host : "node-javascript";
	const archive = route => join(base, route + "1", host + ".tgz");
	const extract = (route, pin) => {
		const dir = join(work, host + "-" + route);
		mkdirSync(dir);
		admitArchive(pin, archive(route), profile, route);
		execFileSync("tar", ["-xzf", archive(route), "-C", dir]);
		return join(dir, "package");
	};
	const a = extract("ordinary", ordinary), b = extract("reviewed", reviewed);
	const check = () => admitInstalled(ordinary, a, profile, "ordinary");
	const original = check();
	const alternate = () => admitInstalled(reviewed, b, profile, "reviewed");
	assert.equal(alternate(), original);
	const reject = (label, fn = check) => deny(host + "/" + label, fn);
	reject("mixed archive", () => admitArchive(ordinary, archive("reviewed"), profile, "ordinary"));
	reject("wrong route", () => admitInstalled(ordinary, a, profile, "reviewed"));
	reject("wrong host", () => admitInstalled(ordinary, a, host === "c" ? "node-typescript" : "c", "ordinary"));
	reject("unknown host", () => admitInstalled(ordinary, a, "other", "ordinary"));
	for(const [label, mutate] of [
		["capability", c => { c.capability = "dictionary"; }]
		, ["ABI", c => { c.scheme.version = 2; }]
		, ["width", c => { c.scheme.wordBits = 32; }]
		, ["endian", c => { c.scheme.endian = "big"; }]
		, ["runtime", c => { c.stamps.node = "unexpected"; }]
	]){
		const stale = structuredClone(ordinary);
		mutate(stale.bundle.contract);
		reject(label, () => admitInstalled(stale, a, profile, "ordinary"));
	}
	const runtime = host === "c" ? "lib/probe.o" : "internal/runner";
	for(const name of [
		"metadata/layout.json"
		, "metadata/sizes.txt"
		, "metadata/plans.json"
		, "metadata/table.json"
		, "metadata/bundle.json", "metadata/api.binding-ir.v5.json", "receipt.json"
		, host === "c" ? "include/probe-graph-types.h" : "index.d.ts", runtime
	]){
		const path = join(a, name);
		const old = readFileSync(path);
		try
		{
			writeFileSync(path, Buffer.concat([old, Buffer.from(" ")]));
			reject("altered " + name);
			if(name === runtime)
			{
				copyFileSync(join(b, runtime), path);
				reject("cross-route runtime");
			}
		}
		finally
		{
			writeFileSync(path, old);
		}
	}
	const detached = join(work, "hidden");
	const review = join(b, "metadata/review.json");
	renameSync(review, detached);
	reject("missing independent approval", alternate);
	renameSync(detached, review);
	const receipt = join(a, "receipt.json"), layout = join(a, "metadata/layout.json");
	const originalReceipt = readFileSync(receipt), originalLayout = readFileSync(layout);
	const fake = read(receipt), altered = read(layout);
	altered.graph.roots.reverse();
	writeFileSync(layout, canonical(altered));
	fake.inventory["metadata/layout.json"] = digest(readFileSync(layout));
	writeFileSync(receipt, canonical(fake));
	reject("self-receipted layout swap");
	writeFileSync(receipt, originalReceipt);
	writeFileSync(layout, originalLayout);
	const extra = join(a, "extra");
	writeFileSync(extra, "undeclared");
	reject("extra artifact");
	rmSync(extra);
	const ir = read(join(a, "metadata/api.binding-ir.v5.json"));
	reject("legacy v3 reader", () => validateBindingIr(ir));
	reject("legacy v4 reader", () => validateOwnedAggregateBindingIr(ir));
	const oldReceipt = host === "c" ? validatePackageSetReceipt : validateComponentPackageReceipt;
	assert.throws(() => oldReceipt(read(receipt)));
	refused.push(host + "/legacy package reader");
	assert.equal(check(), original);
	assert.equal(alternate(), original);
	const legacy = join(import.meta.dirname, "../m1/v1/ordinary");
	const m1 = read(join(legacy, host === "c" ? "c" : "npm", "consumer.json"));
	const swap = join(work, host + "-legacy");
	mkdirSync(swap);
	if(host === "c") mkdirSync(join(swap, "archives"));
	const target = host === "c" ? Object.keys(m1.archives)[0] : m1.receipt.package.archive;
	copyFileSync(archive("ordinary"), join(swap, target));
	reject("new archive under old name", () => admitLegacy(m1, swap, host === "c" ? "c" : "npm"));
	if(host === "node")
	{
		const runner = join(a, runtime);
		const script = [
			'import { first } from "./index.mjs";'
			, 'import { appendFileSync } from "node:fs";'
			, 'import assert from "node:assert/strict";'
			, 'assert.equal(first({ item: 99n }).item, 99n);'
			, 'appendFileSync("internal/runner", "drift");'
			, 'assert.throws(() => first({ item: 99n }), /Runtime identity changed/u);'
		];
		const binary = readFileSync(runner);
		try
		{
			execFileSync(process.execPath, ["--input-type=module", "-e", script.join("\n")], { cwd: a });
			refused.push(host + "/runtime changed after import");
		}
		finally
		{
			writeFileSync(runner, binary);
		}
		assert.equal(check(), original);
		const word = n => {
			const buf = Buffer.alloc(4);
			buf.writeUInt32LE(n);
			return buf;
		};
		const frame = (v, id, op) => Buffer.concat([word(v), Buffer.from(id), word(op)]);
		for(const [label, input, status] of [
			["wrong wire version", frame(2, ordinary.bundle.identity, 0), 5]
			, ["stale wire identity", frame(1, reviewed.bundle.identity, 0), 5]
			, ["unknown operation", frame(1, ordinary.bundle.identity, 1000), 1]
			, ["truncated frame", frame(1, ordinary.bundle.identity, 0), 1]
		]){
			const result = spawnSync(runner, [], { input, timeout: 10000 });
			assert.equal(result.status, status);
			assert.equal(result.stdout.length, 0);
			refused.push(host + "/" + label);
		}
	}
}
assert.equal(dispatched, 0);
writeFileSync(output, JSON.stringify({ refused, dispatched }, null, 2) + "\n");
console.log(refused.length, "negative controls passed");
