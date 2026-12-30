/**
 * A pinned legacy package goes through the unchanged loader. The new
 * preflight checks each original archive before that loader can run.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { admitLegacy } from "./admit.mjs";
import { digest } from "../m3/common.mjs";

const load = path => import(resolve(path));
const { genericRecordEnvironment, genericRecordNodeConsumer, installGenericRecordConsumer }
	= await load("tests/helpers/generic-record-packages.mjs");
const { verifyComponentPackageReceipt } = await load("src/release/component-package-receipt.mjs");
const { readVerifiedPackageSetReceipt } = await load("src/release/package-set-receipt.mjs");
const [archiveRoot, captured, summary, selection] = process.argv.slice(2);
const cases = [];
const saved = readdirSync(captured, { recursive: true }).filter(p => p.endsWith("/npm-0/component-package-receipt.json"));
for(const route of selection ? [selection] : ["ordinary", "reviewed"])
{
	const base = join(import.meta.dirname, "../m1/v1", route);
	const root = join(archiveRoot, "consumers", route);
	mkdirSync(root, { recursive: true });
	const n = JSON.parse(readFileSync(join(base, "npm/consumer.json")));
	const c = JSON.parse(readFileSync(join(base, "c/consumer.json")));
	const find = saved.find(p => digest(readFileSync(join(captured, p))) === n.receiptSha256);
	assert.ok(find, "Missing pinned npm handoff " + route);
	const pkg = join(captured, find, "..");
	const npm = join(root, "npm");
	mkdirSync(npm);
	for(const name of [n.receipt.package.archive, n.receipt.runtime.archive, "component-package-receipt.json"])
		copyFileSync(join(pkg, name), join(npm, name));
	admitLegacy(n, npm, "npm");
	await verifyComponentPackageReceipt({ receiptPath: join(npm, "component-package-receipt.json") });
	const env = { PATH: "/usr/bin:/bin", HOME: npm, npm_config_update_notifier: "false" };
	const run = (command, args) => execFileSync(command, args, { cwd: npm, env, encoding: "utf8", timeout: 180000 });
	writeFileSync(join(npm, "package.json"), '{"private":true,"type":"module"}');
	run("npm", ["install"
		, "--offline"
		, "--ignore-scripts"
		, "--no-audit"
		, "--no-fund"
		, "--no-package-lock"
		, "--cache"
		, join(npm, "empty-cache")
		, "./" + n.receipt.runtime.archive
		, "./" + n.receipt.package.archive]);
	writeFileSync(join(npm, "index.mjs"), genericRecordNodeConsumer());
	const js = JSON.parse(run("node", ["index.mjs"]));
	assert.equal(js.checks, n.checks);
	assert.equal(js.rejections, n.rejections);
	writeFileSync(join(npm, "legacy.mts"), [
		'import * as m from "onboarding-small";'
		, 'const input: m.NatBox = { value: 3n, count: 5n };'
		, 'const a: m.NatBox = m.bump(input);'
		, 'const b: m.NatBoxAgain = m.again(input);'
		, 'if (a.value !== 4n || a.count !== 6n || b.value !== 6n || b.count !== 5n || input.value !== 3n) throw Error("legacy copy");'
	].join("\n"));
	run("node", [resolve("node_modules/typescript/lib/tsc.js")
		, "--strict"
		, "--skipLibCheck"
		, "false"
		, "--target"
		, "ES2022"
		, "--module"
		, "NodeNext"
		, "--moduleResolution"
		, "NodeNext"
		, "legacy.mts"]);
	run("node", ["legacy.mjs"]);
	const handoff = join(archiveRoot, route, "handoff");
	admitLegacy(c, handoff, "c");
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(handoff, "package-set-receipt.json") });
	const environment = genericRecordEnvironment(["c"]);
	const result = await installGenericRecordConsumer({
		profile: "c", consumer: root, handoff, packages: receipt.packages, environment
	});
	assert.equal(result.checks, c.reports[0].checks);
	assert.equal(result.compilerFreePath, true);
	assert.equal(result.offlineInstall, true);
	cases.push({
		route, c: result.checks, js, strictTS: true
		, nodeArchive: n.archiveSha256, runtime: n.receipt.runtime.sha256
		, cArchives: c.archives, legacyReceipt: c.reports[0].receiptSha256
	});
	console.log(route, "M1 npm, strict TS and C copies passed through v3 admission");
}
writeFileSync(summary, JSON.stringify(cases, null, 2) + "\n");
