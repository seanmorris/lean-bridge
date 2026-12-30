/**
 * Reconcile saved browser evidence with the route-specific request and
 * measured package outputs. Compare fresh runs by result, independently
 * of the version string that the browser reports.
 *
 * @file
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { digest } from "../../m3/common.mjs";
import { evidence, local, read, roles } from "./package.mjs";
import { hash } from "./selection.mjs";

const [, , runs] = process.argv;
const identities = new Set(), runtimes = new Set(), packages = new Set();
// Repacking from the same compiler outputs changes only the archive directory.
const producer = read(join(import.meta.dirname, "yaml/evidence/package-set-receipt.json"));
const staged = evidence("reviewed", "yaml");
for(const item of staged.packages)
{
	const [artifact] = item.artifacts;
	artifact.path = "packages/npm/" + artifact.path;
}
assert.deepEqual(producer, staged);
const build = read(join(import.meta.dirname, "yaml/evidence/build.json"));
assert.equal(build.ordinary.archiveSha256, evidence("ordinary", "release").inputs.yaml.sha256);
assert.equal(build.componentWasmSha256, evidence("reviewed", "yaml-admission").request.wasm);

let baseline;
for(const route of ["ordinary", "reviewed"])
{
	const release = evidence(route, "release");
	assert.equal(release.route, route);
	assert.equal(release.version, 1);
	const installed = evidence(route, "installed");
	assert.equal(installed.route, route);
	assert.deepEqual(installed.approvals, release.approvals);
	assert.equal(new Set(installed.denied).size, 33);
	const runtime = release.archives.runtime.files;
	for(const name of ["channel.mjs", "lifetime.mjs"]) assert.equal(runtime[name], digest(local(name)));
	runtimes.add(release.inputs.wasm.sha256);
	for(const role of roles)
	{
		const receipt = evidence(route, role);
		const [component] = receipt.packages.filter(p => p.role === "component");
		const [wasm] = receipt.packages.filter(p => p.role === "runtime");
		assert.equal(component.artifacts[0].sha256, release.inputs[role].sha256);
		assert.equal(wasm.artifacts[0].sha256, release.inputs.wasm.sha256);
		assert.equal(release.archives[role].files["receipt.json"], release.approvals[role]);
		assert.equal(component.runtimeIdentity, wasm.runtimeIdentity);
		packages.add(release.inputs[role].sha256);
		const { offer, request } = evidence(route, role + "-admission");
		assert.equal(request.selection.irVersion, 4);
		assert.equal(request.selection.ir, receipt.profiles[0].bindingIrSha256);
		assert.equal(request.receipt, hash(receipt));
		assert.equal(request.route, route);
		assert.equal(request.selection.role, role);
		assert.equal(request.wasm, release.inputs[role].files["internal/component.so.wasm"]);
		assert.equal(offer.route, route);
		assert.equal(offer.request, hash(request));
		assert.equal(offer.runtime, hash(runtime));
		assert.equal(offer.generator, hash(["selection.mjs", "generate.mjs"].map(name => digest(local(name)))));
		assert.equal(offer.identity, hash({ request, runtime: offer.runtime, generator: offer.generator }));
		assert.equal(hash(offer), release.approvals[role]);
		assert.equal(offer.dispatch.length, role === "ticket" ? 5 : 9);
		for(const [name, sha] of Object.entries(offer.files)) assert.equal(release.archives[role].files[name], sha);
		identities.add(offer.identity);
	}
	const { reports } = evidence(route, "browsers");
	const engines = ["chromium", "firefox", "webkit"];
	assert.deepEqual(reports.map(r => r.engine), engines);
	for(const { engine, version, workers, observed } of reports)
	{
		assert.ok(version.length > 0);
		assert.equal(workers, 18);
		const { identities: actual, ...result } = observed;
		for(const role of roles) assert.equal(actual[role], evidence(route, role + "-admission").offer.identity);
		baseline ??= result;
		assert.deepEqual(result, baseline);
		assert.equal(result.checks.length, 63);
		assert.equal(new Set(result.checks).size, 63);
		assert.equal(result.rejected.length, 79);
		assert.equal(new Set(result.rejected).size, 79);
		assert.deepEqual(result.ticket, { serial: "9007199254740993", label: "gate\0💠", leases: 0 });
		assert.deepEqual(result.document, { original: "9007199254740993", replacement: "7", leases: 0 });
		for(const name of ["ticket", "document"])
		{
			const topic = name === "ticket" ? "ticket" : "yaml";
			const commits = name === "ticket" ? ["t2", "t73"] : ["2", "73"];
			assert.deepEqual(result.react[name], { commits, cleaned: 3, cancelled: 17 });
			assert.deepEqual(result.worker[name], { original: "42", replacement: "71", leases: 0 });
			for(const key of ["deadline", "after deadline", "wrong component", "in-flight abort", "post-close child"])
				assert.ok(result.rejected.includes(topic + " worker " + key));
			assert.ok(result.checks.includes(topic + " worker late replies ignored"));
		}
		console.log(route, engine, version, workers, "workers,", result.checks.length, "checks,", result.rejected.length, "refusals");
	}
	if(runs)
	{
		const current = read(join(runs, route + ".json"));
		assert.equal(current.route, route);
		const omitVersion = ({ engine, workers, observed }) => ({ engine, workers, observed });
		assert.deepEqual(current.reports.map(omitVersion), reports.map(omitVersion));
	}
}
assert.equal(identities.size, 4);
assert.equal(packages.size, 4);
assert.equal(runtimes.size, 1);
