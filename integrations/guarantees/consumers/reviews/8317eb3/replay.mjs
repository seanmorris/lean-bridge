/** @file Check the recorded builds against their receipts and client results, without installing anything. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson, sha256 } from "../../../../../src/capsule/node.mjs";
import { targets as packageTargets } from "../../check-client-sets.mjs";
import { families, inventoryTarget, sourceFor } from "../../installed-inventory.mjs";

const revision = "8317eb30c2c191a180b4953e1c9198fc55fd2543";
const engine = "8bd9ab4155343905248b09525b3f9d48b3cfbfcf9128d5353ceeabf806f7288b";
const flakeLock = "81cffbee9e26c9a7a8f7a2aa6257252cc2efb1895513e4894d5a7c5257df7dc5";
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const hash = value => sha256(canonicalJson(value));
const targets = {
	c: "69a46372abae75ca67ea0b7006ccb074de688fdb6929ebb8458c98be7a340f76"
	, cpp: "0902156cb1c74c02cbaa94334a8e56bd2a67dff4065a11b806d1ec27e7941ce6"
	, pypi: "be654668011bcea33f38b2c21066f79bfb6817b99b018d81e8f766ab3784b0e5"
	, cpan: "a3387df26d7f6a9f1b4237becc4a9656bc9a613a779bca2164a8d9d507f4989a"
	, cargo: "f806b115e7654243348ff39d052fc627a428b26d23f402ff7ec65ce20e646ad4"
	, maven: "3582007b62afcfcb100395ffb050e6d09ce695e4fc9e0d88d8279482b9de1434"
	, nuget: "cc188967cf0660f353297c64e1b7461a0addf0f09444f55ee70c7459ad51fb25"
	, rubygems: "4c56f50ce55cbf38badf02911f76f6a8d8038ff51562156bf2cb96b8ab4c30f1"
	, "php-native": "bcacb2d2847ab51cd222a350044c5a4eb384ee9866befa67d88a570659ce1ce5"
	, "php-wasm": "eb6054a3faf045fe46dee4c9efc5b457f874bd364008f2f29a25b8f3d2f61690"
	, "wit-wasi": "8bf184a5a3080618103db2a14df33a51f992eaab01dc61c2c747482a54571ab9"
	, npm: "46dbb2668e514793baab7f029b7404ab538ae0b7c81c2618685771439a07aea4"
};
// Computed from the original offline runs, including tool and example identifiers.
const observations = {
	c: "e4afaca581d25c7d99d00eba201c1b5934b0b2594df6feb4e7fc274cee7a4bd2"
	, cpp: "f27c5152f71bfdd6cff4e81afa90aaf5ada4c7a1697cbc0f694b6bbb10694d39"
	, pypi: "a7da41300227312554fa5e8841d99a830961862eaf1175bf28551b8972cc8567"
	, cpan: "4509c4f332ae73686c602ec6ab16a2fb289d2d17257489622e44b08f45c0db79"
	, cargo: "8d0ea2d299d2fc1166795cd3775e648506af050a85d2bfc984110e706753315a"
	, maven: "686a87f0f6c5fe7c6590ac1c367e128050d586541b9eb5231ddb4f2ea2a09df3"
	, nuget: "75f873b47f5b1827444b6b35d060ade387e6bf90888ded710c9bb87917c96212"
	, rubygems: "4548b591f31640e954eb3d7b068e4a2c91eefd9f2f12dfdde7f642e2077f9832"
	, "php-native": "65ffd312f5efa958b08d20b13279fb499f14987a48aab5e2b156a9bec1a2d949"
	, "php-wasm": "69714cff6f85da99e2962949217fe7b76d0fb1bb1aee3066f7744144074c768d"
	, "wit-wasi": "17c7b58a64e938d761f473773a092b52c64dcbfa494373b32c0a7533982cf8ba"
	, npm: "719cfc80d5defb9f1bd89577f53954a18c22fcf98f79a6a4b0bd22ba8f7e5d4d"
};

// Use the same ordered file list as inspectLeanProject. These generated
// projects store the export settings as compact JSON in declaration order.
const sourceTree = files => sha256(Object.keys(files).sort((a, b) => a.localeCompare(b))
	.map(path => files[path] + "  " + path + "\n").join(""));
const checkInputs = ({ settings, files }, tree, target, route) => {
	assert.equal(sourceTree(files), tree);
	assert.equal(files["lean-bridge.exports.json"], sha256(JSON.stringify(settings)));
	assert.deepEqual(Object.keys(settings.targets), [target], "Wrong export target");
	assert.equal(Object.keys(files).some(file => file.endsWith(".binding-ir.json")), route === "reviewed");
};

const checkPair = ({ report, receipt, builder }, match, identity, control) => {
	const { target, candidate } = match;
	const npm = target === "npm";
	assert.equal(report.result, "passed");
	assert.equal(report.failure, null);
	assert.deepEqual(report.differences, []);
	assert.equal(report.policy.cleanCommittedSource, true);
	assert.equal(report.policy.externalRegistryWrites, false);
	assert.equal(report.policy.independentSourceCheckouts, true);
	assert.equal(report.policy.independentBuildOutputs, true);
	assert.equal(report.policy.byteIdenticalArtifactsRequired, true);
	assert.equal(candidate.revision, revision);
	assert.equal(candidate.reportSha256, hash(report));
	const inventorySha256 = hash(report.artifacts);
	const selection = npm ? { component: report.component } : { targets: [target] };
	const id = hash({ source: report.source, ...selection, inventorySha256 });
	assert.deepEqual(report.candidate, { id, inventorySha256 });
	assert.equal(id, candidate.candidateId);

	const files = new Map(report.artifacts.map(file => [file.path, file]));
	assert.equal(files.size, report.artifacts.length);
	const file = path => files.get(npm ? "packages/npm/" + path : path);
	assert.equal(file("package-set-receipt.json").sha256, hash(receipt));
	assert.equal(hash(receipt), match.receiptSha256);
	assert.equal(receipt.source.treeSha256, match.sourceTree);
	if(npm)
	{
		assert.deepEqual(identity.gate, candidate);
		assert.equal(identity.checkedSha256, file("component/package/checked.d.ts").sha256);
		assert.ok(["component", "set"].includes(identity.receiptKind));
		const installed = identity.receiptKind === "component" ? "component-package-receipt.json" : "package-set-receipt.json";
		assert.equal(file(installed).sha256, identity.receipt);
	}
	else
	{
		assert.deepEqual(report.targets, [target]);
		assert.equal(report.policy.isolatedBuildsRequired, true);
		assert.equal(file("builder-identity.json").sha256, hash(builder));
		assert.equal(identity.receipt, match.receiptSha256);
		assert.equal(identity.receiptKind, "set");
		assert.equal(builder.mode, "isolated");
		assert.deepEqual(builder.targets, [target]);
		assert.equal(builder.definition.engineIdentitySha256, engine);
		assert.equal(builder.definition.flakeLockSha256, flakeLock);
		assert.deepEqual(builder.routes, [target === "php-wasm" ? "php-wasm" : "native-engine"]);
		assert.equal(builder.packageSetReceipt.sha256, match.receiptSha256);
		assert.deepEqual(builder.source, receipt.source);
	}
	assert.deepEqual(report.builds.map(build => build.name), ["A", "B"]);
	assert.deepEqual(report.builds[0].phpWasmInputs, report.builds[1].phpWasmInputs);
	for(const build of report.builds)
	{
		assert.equal(build.builder.mode, "isolated");
		assert.equal(build.builder.transport, "docker");
		assert.equal(build.artifacts, files.size);
		if(npm)
		{
			assert.equal(build.backend, identity.receiptKind === "component" ? "docker" : "docker-nix");
			assert.equal(build.engineIdentitySha256, engine);
			assert.match(build.componentIdentitySha256, /^[a-f0-9]{64}$/u);
			assert.equal(build.componentIdentitySha256, report.builds[0].componentIdentitySha256);
			assert.equal(build.receiptSha256, identity.receipt);
			continue;
		}
		assert.equal(build.sharedRuntime, null);
		if(target === "php-wasm") assert.match(build.phpWasmInputs.identity, /^[a-f0-9]{64}$/u);
		else assert.equal(build.phpWasmInputs, null);
		assert.deepEqual(build.builder.outputs, builder.definition.outputs);
		assert.equal(build.receiptSha256, match.receiptSha256);
	}

	const packages = receipt.packages.filter(pkg => pkg.target === target);
	const component = packages.find(pkg => pkg.role === "component");
	const profile = receipt.profiles.find(item => item.id === component.profile);
	if(target === "php-native") assert.deepEqual(identity.compiled, profile);
	assert.equal(profile.runtimeIdentity, match.runtimeIdentity);
	assert.equal(profile.bindingIrSha256, match.bindingIrSha256);
	assert.equal(identity.binding, match.bindingIrSha256);
	assert.equal(match.receiptKind, identity.receiptKind);
	const byPath = (a, b) => a.path.localeCompare(b.path);
	const archives = packages.flatMap(pkg => pkg.artifacts);
	if(npm)
	{
		assert.deepEqual(component.artifacts.map(a => a.sha256), [identity.component]);
		assert.deepEqual(packages.find(p => p.role === "runtime").artifacts.map(a => a.sha256), [identity.runtime]);
	}
	else assert.deepEqual(archives.toSorted(byPath), identity.archives.toSorted(byPath));
	for(const archive of archives)
	{
		assert.equal(file(archive.path).sha256, archive.sha256);
		assert.equal(file(archive.path).bytes, archive.bytes);
	}
	assert.deepEqual(control.changedArchives.toSorted(), archives.map(a => a.path).sort());
	assert.equal(control.missingReceipt, true);
	assert.equal(control.stale, "binding");
};

const reports = new Map();
const append = (file, observation) => {
	if(!reports.has(file)) reports.set(file, []);
	reports.get(file).push(observation);
};

for(const [target, digest] of Object.entries(targets))
{
	const record = read("builds/" + target + ".json");
	const inputs = read("inputs/" + target + ".json");
	const load = name => read("observed/" + target + "/" + name + ".json");
	const { result, controls, ...header } = load("review");
	const family = families.php.includes(target) ? "php" : Object.keys(packageTargets).find(key => packageTargets[key] === target);
	const readClient = (key, profile) => target === "npm"
		? load(key === "node" && profile !== "node-typescript" ? "node-javascript" : profile)
		: load(key + "-evidence");
	const observed = inventoryTarget(readClient, family, target);
	const profiles = family === "php" ? [target] : families[family];
	const { rows } = observed.reports[0];

	if(target === "cpan")
		test("Perl: the corrected client used the exact packages the original client rejected", () => {
			const original = read("cpan-original.json");
			assert.equal(original.revision, revision);
			assert.deepEqual(original.records.map(r => r.label).sort(), result.matches.map(m => m.label).sort());
			for(const failure of original.records)
			{
				const [, route, name] = failure.label.split("/");
				const current = load("perl-" + name + "-evidence").find(row =>
					row.route === route && row.configuration === failure.configuration);
				assert.equal(failure.configuration, "5.36.3-threaded");
				assert.equal(failure.step, "Makefile.PL");
				assert.equal(failure.exitCode, 255);
				assert.match(failure.message, /^No compatible prebuilt XS for this Perl;/u);
				assert.equal(failure.receiptSha256, current.receiptSha256);
				assert.equal(current.xsInstallMode, "build-xs");
			}
		});

	test(target + ": complete build and client records", () => {
		assert.equal(hash(record), digest);
		assert.equal(record.target, target);
		assert.equal(record.revision, revision);
		assert.deepEqual(header, { revision, target });
		assert.deepEqual(observed.issues, []);
		assert.deepEqual(result.issues, []);
		assert.equal(rows.length, 8 * profiles.length);
		assert.equal(result.sourceProjectsMatched, 8);
		assert.equal(result.handoffs, 8);
		assert.equal(Object.keys(record.gates).length, 8);
		assert.deepEqual(Object.keys(inputs).sort(), Object.keys(record.gates).sort());
		assert.equal(result.matches.length, rows.length);
		assert.equal(new Set(result.matches.map(m => m.candidate.candidateId)).size, 8);
		assert.equal(controls.length, 8);
		if(target === "cpan")
			for(const name of new Set(rows.map(row => row.name)))
			{
				const installed = load("perl-" + name + "-evidence");
				assert.equal(installed.length, 8);
				for(const row of installed) assert.equal(row.xsInstallMode, "build-xs");
			}
	});

	test(target + ": reject an incorrect interval result from the right package", () => {
		if(target === "npm")
		{
			const altered = load("browser-javascript");
			altered.runs[0].clients.find(row => row.route === "ordinary" && row.coordinate === "intervals").rejection = "wrong";
			const changed = inventoryTarget((name, profile) => profile === "browser-javascript" && name !== "node"
				? altered : readClient(name, profile), family, target);
			assert.deepEqual(changed.issues.map(issue => issue.label), ["browser-javascript/ordinary/intervals"]);
			return;
		}
		const profile = profiles[0];
		const key = sourceFor(family, profile, "intervals");
		const altered = load(key + "-evidence");
		const row = altered.find(r => r.route === "ordinary"
			&& (family !== "jvm" || r.language === profile)
			&& (family !== "ruby" || r.name === "intervals"));
		if(target === "php-native") row.calls[0].width = "8";
		else if(target === "php-wasm") row.observation.width = "8";
		else if(family === "wit") row.checks--;
		else row.output = "wrong width";
		const changed = inventoryTarget(name => name === key ? altered : load(name + "-evidence"), family, target);
		assert.deepEqual(changed.issues.map(issue => issue.label), [profile + "/ordinary/intervals"]);
	});

	test(target + ": reject a consistent source tree for the wrong target", () => {
		const other = target === "php-native" ? "maven" : "php-native";
		const { files, settings } = structuredClone(inputs["ordinary/intervals"]);
		settings.targets = { [other]: { name: other === "maven" ? "org.leanbridge:intervals" : "example/intervals", version: "1.0.0" } };
		files["lean-bridge.exports.json"] = sha256(JSON.stringify(settings));
		assert.throws(() => checkInputs({ files, settings }, sourceTree(files), target, "ordinary"), /Wrong export target/u);
	});

	test(target + ": preserve every recorded observation", () => {
		const dir = "observed/" + target + "/";
		const files = readdirSync(new URL(dir, import.meta.url));
		const saved = Object.fromEntries(files.map(file => [file, read(dir + file)]));
		assert.equal(hash(saved), observations[target]);
	});

	test(target + ": reject a changed receipt, missing build, or stale client", () => {
		const key = "ordinary/intervals";
		const label = profiles[0] + "/" + key;
		const pair = record.gates[key];
		const match = result.matches.find(m => m.label === label);
		const control = controls.find(c => c.id === target + "/" + key);
		const { identity } = rows.find(row => row.profile === profiles[0] && row.route === "ordinary" && row.name === "intervals");
		checkPair(pair, match, identity, control);

		const changed = structuredClone(pair);
		changed.receipt.packages[0].artifacts[0].bytes++;
		assert.throws(() => checkPair(changed, match, identity, control), assert.AssertionError);

		// Refresh the outer digest to exercise the actual two-build requirement.
		const single = structuredClone(pair);
		single.report.builds.pop();
		const revised = structuredClone(match);
		revised.candidate.reportSha256 = hash(single.report);
		assert.throws(() => checkPair(single, revised, identity, control), assert.AssertionError);

		const stale = { ...identity, binding: "0".repeat(64) };
		assert.throws(() => checkPair(pair, match, stale, control), assert.AssertionError);
	});

	for(const { profile, route, name, identity } of rows)
	{
		const key = route + "/" + name;
		const label = profile + "/" + key;
		const match = result.matches.find(m => m.label === label);
		const control = controls.find(c => c.id === target + "/" + key);
		const observation = { label, identity, match, control };
		append("family-" + family + ".json", observation);
		if(families[family].length > 1) append("profile-" + profile + ".json", observation);
		test(label, () => {
			assert.equal(match.target, target);
			checkInputs(inputs[key], match.sourceTree, target, route);
			checkPair(record.gates[key], match, identity, control);
		});
	}
}

test("the combined review accounts for every build, source project, and installed client", () => {
	const index = read("reports/index.json");
	assert.equal(hash(index), "c8d2b7cb0cebe6b8dffc5124abc9a00d4bf46ac0be86f42b710da225cc1ecc3e");
	assert.equal(index.revision, revision);
	assert.deepEqual(index.archiveOnly, []);
	assert.equal(index.observations, 136);
	assert.equal(index.sourceProjectsMatched, 96);
	assert.equal(index.twoBuildReportsMatched, 96);
	assert.equal(index.packageSets, 96);
	assert.equal(reports.size, 20);
	assert.deepEqual(index.files.map(f => f.path).sort(), [...reports.keys()].sort());
	const byLabel = (a, b) => a.label.localeCompare(b.label);
	for(const { path, sha256: digest } of index.files)
	{
		const report = read("reports/" + path);
		assert.equal(hash(report), digest, path);
		assert.deepEqual(report.observations.toSorted(byLabel), reports.get(path).toSorted(byLabel), path);
	}
});
