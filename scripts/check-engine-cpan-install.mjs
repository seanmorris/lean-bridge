/**
 * Check CPAN archives built by the locked native engine on the four pinned Perl ABIs.
 *
 * The engine ships XS as source only (LEAN_BRIDGE_PERL_XS=source-only), so this lane requires:
 * no prebuilt XS in either package; `auto` and `build-xs` installs that compile the generated XS,
 * traced as `generated-xs-only`, and pass the Perl consumer test and documentation example; and
 * a `prebuilt-only` install that stops with its diagnostic. It does not replace the prebuilt-XS
 * evidence that scripts/check-perl-prepared-install.mjs checks.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "../src/capsule/node.mjs";
import { installCpanArchive } from "../src/release/cpan-install.mjs";
import { traceCpanInstall } from "../src/release/cpan-install-trace.mjs";
import { processBuildRunner } from "../src/build/process-runner.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// The pinned ABI matrix: each version, threaded and unthreaded. Identified from each Perl's
// own Config, never from its path.
const pinnedAbis = ["5.36.3 define", "5.36.3 undef", "5.38.2 define", "5.38.2 undef"];

const flags = new Map();
for(let index = 2; index < process.argv.length; index += 2)
{
	const flag = process.argv[index], value = process.argv[index + 1];
	assert.ok(["--release", "--output", "--perls"].includes(flag) && value && !flags.has(flag), "Use --release DIRECTORY --output NEW_DIRECTORY --perls JSON_ARRAY");
	flags.set(flag, value);
}
assert.equal(flags.size, 3, "All three arguments are required");
const release = resolve(flags.get("--release")), output = resolve(flags.get("--output"));
const perls = JSON.parse(flags.get("--perls"));
assert.ok(Array.isArray(perls) && perls.length === pinnedAbis.length && perls.every(perl => typeof perl === "string" && perl.startsWith("/")), "Name the four pinned Perls by absolute path");

const configOf = async perl => JSON.parse((await processBuildRunner.capture({ command: perl
	, args: ["-MConfig", "-MJSON::PP", "-e", 'print JSON::PP->new->canonical->encode({ version => $Config{version}, threads => $Config{useithreads} // "undef", archname => $Config{archname}, ptrsize => $Config{ptrsize} })']
	, cwd: root })).stdout);
const configs = await Promise.all(perls.map(configOf));
assert.deepEqual(configs.map(config => `${config.version} ${config.threads}`).sort(), pinnedAbis, "The Perls must cover exactly the pinned ABI matrix");
// Config values are strings, ptrsize included.
assert.ok(configs.every(config => config.ptrsize === "8" && /^x86_64-linux/.test(config.archname)), "Only 64-bit x86-64 Linux Perls are supported");

const receipt = JSON.parse(await readFile(join(release, "native-release.json"), "utf8"));
assert.equal(receipt.ecosystem, "cpan");
assert.equal(receipt.packages.length, 2);
for(const entry of receipt.packages)
{
	assert.match(entry.archive, /^LeanBridge-[A-Za-z0-9_.-]+\.tar\.gz$/);
	assert.equal(sha256(await readFile(join(release, "archives", entry.archive))), entry.sha256);
	assert.deepEqual(entry.abiVariants, [], `${entry.archive} must carry no prebuilt XS`);
}

await mkdir(output);
// Each distribution unpacked once, as the trace's reference for what was installed.
const distributions = join(output, "distributions");
await mkdir(distributions);
const packageRoots = [];
for(const entry of receipt.packages)
{
	await processBuildRunner.capture({ command: "tar", args: ["-xzf", join(release, "archives", entry.archive), "-C", distributions], cwd: output });
	packageRoots.push(join(distributions, entry.archive.replace(/\.tar\.gz$/, "")));
}

const results = [];
for(const [index, perl] of perls.entries())
{
	const config = configs[index];
	const refused = installCpanArchive({
		archive: join(release, "archives", receipt.packages[0].archive)
		, workingRoot: output
		, prefix: join(output, `perl-${index}-prebuilt-only`)
		, perl
		, mode: "prebuilt-only"
	});
	await assert.rejects(refused, error => /No compatible prebuilt XS for this Perl; use auto or build-xs with matching headers and a C compiler/.test(`${error.message}\n${error.details?.stderr ?? ""}`)
		, `${perl}: prebuilt-only must stop with its diagnostic`);
	for(const mode of ["auto", "build-xs"])
	{
		const prefix = join(output, `perl-${index}-${mode}`);
		let installed;
		for(const entry of receipt.packages)
			installed = await installCpanArchive({ archive: join(release, "archives", entry.archive), workingRoot: output, prefix, perl, mode });
		const installRoot = join(prefix, "lib/perl5", config.archname);
		const traces = [];
		for(const packageRoot of packageRoots) traces.push(await traceCpanInstall({ packageRoot, installRoot }));
		assert.ok(traces.every(trace => trace.operation === "generated-xs-only"), `${perl}: ${mode}: every installed XS must be compiled from the supplied source`);
		const env = { ...process.env, PERL5LIB: installed.perl5lib };
		delete env.LEAN_BRIDGE_PERL_OTHER;
		const run = file => processBuildRunner.capture({ command: perl, args: [join(root, file)], cwd: output, env });
		const consumer = await run("tests/fixtures/perl/consumer.t");
		assert.doesNotMatch(consumer.stdout, /^not ok/m);
		assert.match(consumer.stdout, /1\.\.173\s*$/);
		const example = await run("tests/fixtures/documentation/consumers/perl/consumer.pl");
		assert.equal(example.stdout, "42\n42\n42\n41\n");
		results.push({
			perl
			, version: config.version
			, threads: config.threads
			, mode
			, operations: traces.map(trace => trace.operation)
			, checks: 173
			, documentationExample: "passed"
		});
		process.stdout.write(`${perl} (${config.version}, threads ${config.threads}): ${mode}: generated XS traced; 173 checks and documentation example passed\n`);
	}
}
const report = {
	schemaVersion: 1, lane: "native-engine-source-only-xs"
	, configurationSha256: receipt.configurationSha256
	, glibcMinimumVersion: receipt.glibcMinimumVersion
	, packages: receipt.packages, prebuiltOnly: "refused on every Perl", results
};
await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
