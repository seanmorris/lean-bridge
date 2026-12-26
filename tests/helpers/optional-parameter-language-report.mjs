/**
 * Independently validate retained optional-parameter language packages.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { validatePackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import {
	optionalParameterExports, optionalParameterModule
} from "./optional-parameter-fixture.mjs";
import { optionalParameterMatrixCases } from "./optional-parameter-matrix.mjs";
import {
	checkOptionalParameterNativeComponentRecords
	, optionalParameterComponentFactKeys, optionalParameterNativeRecordNames
	, optionalParameterTargetConfiguration
} from "./optional-parameter-packages.mjs";
import {
	optionalParameterPythonPatterns, optionalParameterRubyPatterns
} from "./optional-parameter-installed-contract.mjs";

export const optionalParameterLanguageProfiles = Object.freeze([
	"perl", "python", "ruby", "rust"
]);
const target = Object.freeze({
	perl: "cpan", python: "pypi", ruby: "rubygems", rust: "cargo"
});
const extension = Object.freeze({
	perl: "pl", python: "py", ruby: "rb", rust: "rs"
});
const factKeys = [
	"archives", ...optionalParameterComponentFactKeys
	, "packageSetReceiptSha256"
];
const digest = value => assert.match(value, /^[a-f0-9]{64}$/u);
const closureKeys = Object.freeze({
	perl: ["installedFilesSha256", "interpreterSha256", "receiptsSha256"]
	, python: [
		"baselineSha256", "environmentSha256", "interpreterSha256", "python"
		, "receiptSha256"
	]
	, ruby: [
		"environmentSha256", "gemspecSha256", "interpreterSha256"
		, "packageFileSetSha256", "receiptSha256"
	]
	, rust: [
		"cargoSha256", "compilerSha256", "executableSha256"
		, "packageFileSetSha256", "receiptSha256"
	]
});
const apiPatterns = Object.freeze({
	perl: [
		/\*word = sub/u, /push @args, 7 if @args == 0/u
		, /\*present = sub/u, /Some->new\(9\)/u
	]
	, rust: [
		/macro_rules! word/u, /\$crate::word\(7\)/u
		, /macro_rules! present/u, /Some\(9\)/u
	]
});

/**
 * Validate the exact installed-package closure for one language profile.
 *
 * @param profile - Perl, Python, Ruby or Rust profile.
 * @param closure - Retained closure observation.
 */
export const validateOptionalParameterLanguageClosure = (profile, closure) => {
	assert.ok(optionalParameterLanguageProfiles.includes(profile));
	assert.ok(closure && typeof closure === "object");
	assert.deepEqual(Object.keys(closure).sort(), [...closureKeys[profile]].sort());
	for(const key of closureKeys[profile].filter(key => key.endsWith("Sha256")))
		digest(closure[key]);
	if(profile === "python")
		assert.match(closure.python, /^3\.(?:1[1-9]|[2-9][0-9])\.[0-9]+$/u);
};

/**
 * Validate one retained ordinary or reviewed report.
 *
 * @param report - Parsed retained report.
 * @param root0 - Exact expected profile, author route and revision.
 * @param root0.profile - Perl, Python, Ruby or Rust profile.
 * @param root0.route - Ordinary or independently reviewed author route.
 * @param root0.producerCommit - Exact package producer revision.
 */
export const validateOptionalParameterLanguageReport = (report, {
	profile, route, producerCommit
}) => {
	assert.ok(optionalParameterLanguageProfiles.includes(profile));
	assert.ok(["ordinary", "reviewed"].includes(route));
	assert.match(producerCommit, /^[a-f0-9]{40}$/u);
	assert.equal(report.schemaVersion, 1);
	assert.equal(report.profile, profile);
	assert.equal(report.route, route);
	assert.equal(report.producerCommit, producerCommit);
	for(const key of [
		"reproducible", "authorInputsUnchanged", "sourceRemovedBeforeInstallation"
		, "offlineInstall", "compilerFreePath", "relocatedInstallation"
	]) assert.equal(report[key], true, key);
	assert.equal(report.independentBuilds, 2);
	assert.equal(report.builds.length, 2);
	assert.deepEqual(report.builds[1], report.builds[0]);
	for(const fact of report.builds)
	{
		assert.deepEqual(Object.keys(fact).sort(), factKeys);
		for(const key of factKeys.filter(key => key.endsWith("Sha256")))
			digest(fact[key]);
		assert.equal(fact.declarations, 7);
		assert.equal(fact.authenticatedDefaults, 7);
		assert.ok(Object.keys(fact.archives).length >= 1);
		for(const value of Object.values(fact.archives)) digest(value);
	}
	validatePackageSetReceipt(report.receipt);
	assert.equal(report.receipt.component.id, "defaults@1.0.0");
	assert.ok(report.receipt.packages.some(item => item.target === target[profile]
		&& item.role === "component"));
	assert.equal(report.receipt.profiles.length, 1);
	assert.equal(report.receipt.profiles[0].bindingIrSha256
		, report.builds[0].bindingIrSha256);
	const item = report.observation;
	assert.equal(item.profile, profile);
	assert.equal(item.checks, 23);
	assert.equal(item.runtimeChecks, profile === "rust" ? 21 : 23);
	assert.equal(item.invalidHostValues, 2);
	assert.equal(item.explicitHostNull, true);
	assert.equal(item.offlineInstall, true);
	assert.equal(item.compilerFreePath, true);
	assert.deepEqual(item.executions, [
		{ checks: item.runtimeChecks, relocated: false }
		, { checks: item.runtimeChecks, relocated: true }
	]);
	digest(item.consumerSha256); digest(item.apiSha256);
	validateOptionalParameterLanguageClosure(profile, item.closure);
	if(profile === "rust")
	{
		assert.equal(item.invalidCompile.rejected, true);
		assert.match(item.invalidCompile.diagnostic
			, /(?:E0308|mismatched types|expected u32)/u);
		assert.equal(report.dependencies.archive, "rust-dependencies.tar.gz");
		digest(report.dependencies.sha256); digest(report.dependencies.lockSha256);
		assert.ok(report.dependencies.packages.length >= 2);
	}
	else
	{
		assert.equal(item.invalidCompile, null);
		assert.equal(report.dependencies, null);
	}
	return {
		lane: `language-${profile}`, route, producerCommit, profiles: [profile]
		, cases: optionalParameterMatrixCases, checks: 23, executions: 2
	};
};

/**
 * Authenticate sources, compiler plans, archives and public API defaults.
 *
 * @param read - Safe reader rooted at one retained route.
 * @param options - Exact expected profile, author route and revision.
 */
export const checkOptionalParameterLanguageRecords = async (read, options) => {
	const json = async path => {
		const bytes = await read(path), value = JSON.parse(bytes);
		assert.equal(bytes.toString(), canonicalJson(value), path);
		return value;
	};
	const report = await json("report.json");
	const result = validateOptionalParameterLanguageReport(report, options);
	const expectedConfiguration = {
		schemaVersion: 1, modules: [optionalParameterModule]
		, ...options.route === "ordinary"
			? { exports: [...optionalParameterExports] } : {}
		, targets: optionalParameterTargetConfiguration([options.profile])
	};
	const fixture = path => execFileSync("git", [
		"show", `${options.producerCommit}:${path}`
	]);
	const leanSource = fixture(
		"tests/fixtures/onboarding/optional-parameters/Defaults.lean"
	);
	for(const attempt of [0, 1])
	{
		const prefix = `build-${attempt}/`;
		assert.deepEqual(await json(prefix + "configuration.json")
			, expectedConfiguration);
		assert.deepEqual(await read(prefix + "Defaults.lean"), leanSource);
		const component = await checkOptionalParameterNativeComponentRecords(
			read, prefix);
		const receiptBytes = await read(prefix + "package-set-receipt.json");
		const receipt = JSON.parse(receiptBytes);
		validatePackageSetReceipt(receipt);
		const fact = report.builds[attempt];
		for(const key of optionalParameterComponentFactKeys)
			assert.equal(fact[key], component[key], key);
		assert.equal(fact.packageSetReceiptSha256, sha256(receiptBytes));
		assert.deepEqual(receipt, report.receipt);
	}
	for(const name of [
		...optionalParameterNativeRecordNames
		, "package-set-receipt.json", "configuration.json", "Defaults.lean"
	]) assert.deepEqual(await read(`build-0/${name}`)
		, await read(`build-1/${name}`), name);
	const suffix = extension[options.profile];
	const source = await read(`${options.profile}/consumer.${suffix}`);
	assert.deepEqual(source, fixture(
		`tests/fixtures/optional-parameter-consumers/${options.profile}.${suffix}`
	));
	assert.equal(report.observation.consumerSha256, sha256(source));
	const api = await read(`${options.profile}/api.txt`);
	const patterns = options.profile === "python"
		? optionalParameterPythonPatterns(options.route, options.producerCommit)
		: options.profile === "ruby"
			? optionalParameterRubyPatterns(options.route, options.producerCommit)
			: apiPatterns[options.profile];
	for(const pattern of patterns)
		assert.match(api.toString(), pattern);
	assert.equal(report.observation.apiSha256, sha256(api));
	assert.deepEqual(await json("handoff/package-set-receipt.json")
		, report.receipt);
	if(options.profile === "rust")
	{
		assert.deepEqual(await read("rust/invalid.rs"), fixture(
			"tests/fixtures/optional-parameter-consumers/rust-invalid.rs"));
		assert.equal(sha256(await read(`dependencies/${report.dependencies.archive}`))
			, report.dependencies.sha256);
	}
	return result;
};
