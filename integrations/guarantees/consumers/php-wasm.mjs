/** @file Run the same PHP examples in source-free npm and Composer installations. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { copiedCleanEnvironment } from "../../../tests/helpers/copied-fixture-install.mjs";
import { installedPhpWasmCorpus } from "../../../tests/helpers/type-corpus-php-wasm-install.mjs";
import { browserPhpWasmCorpus } from "../../../tests/helpers/type-corpus-php-wasm-browser.mjs";

const root = resolve(process.argv[2]);
const route = process.argv[3], name = process.argv[4] ?? "intervals";
assert.ok(["ordinary", "reviewed"].includes(route));
const examples = {
	intervals: ["LeanIntervals", "width"]
	, callbacksubtypes: ["LeanCallbacksubtypes", "call_host"]
	, borrow: ["LeanOwnedAggregates", "transfer_ticket"]
	, transfer: ["LeanOwnedAggregates", "retain_ticket"]
};
assert.ok(Object.hasOwn(examples, name));
const [module, probe] = examples[name];
const file = module === "LeanOwnedAggregates" ? "ownership" : name;
const audit = process.argv[5] === "--audit";
const original = await readFile(new URL(audit ? "rejections.php" : "./php-" + file + ".php", import.meta.url), "utf8");
const source = mode => {
	const code = original.replace(/declare\(strict_types=[01]\);/u, "declare(strict_types=" + (mode === "strict" ? 1 : 0) + ");")
		.replace(/^require .+vendor\/autoload\.php';$/mu, "$argv = ['example','" + route + "','" + name + "'];\n"
			+ "if (PHP_INT_SIZE !== 4) throw new RuntimeException('Expected 32-bit PHP');");
	assert.ok(code.includes("$argv = ") && !code.includes("vendor/autoload.php"));
	if(!audit && name === "intervals") return code + `
$low = N::of('2147483647');
$high = N::of('6442450943');
$wide = WidthInput::create(new Interval($low, $high));
check((string) $wide->run() === '4294967296', 'Width exceeds a 32-bit word');
fails(TypeError::class, fn() => new Interval(1, $high));
check((string) $wide->run() === '4294967296', 'Recovery after a wrong PHP integer type');
`;
	return code;
};
const settings = {
	npm: { name: "@example/" + name, version: "1.0.0" }
	, composer: { name: "example/" + name, version: "1.0.0" }
};
const request = arrangement => JSON.stringify({
	module, operations: { probe }
	, autoload: arrangement === "composer" ? "vendor/autoload.php" : "vendor/" + settings.composer.name + "/bootstrap.php"
}) + "\n";
const receiptPath = join(root, "package-set-receipt.json");
const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
const packageSet = JSON.parse(await readFile(join(root, "packages/php-wasm/php-wasm-package-set.json")));
const consumer = await mkdtemp(join(tmpdir(), "php-wasm-example-"));
const options = {
	t: { diagnostic: message => console.error(message) }
	, library: { id: name + "-" + route }, environment: process.env
};
try
{
	const { phpWasm: run } = await installedPhpWasmCorpus({
		...options, consumer, handoff: root, receipt, packageSet
		, clean: copiedCleanEnvironment, fixture: { settings, source, request }
	});
	assert.equal(run.component.pointerBits, 32);
	assert.equal(Object.hasOwn(run.component.sourceIdentity, "reviewedBindingIr"), route === "reviewed");
	// Repeat the browser checks with the real Composer vendor tree instead
	// of the embedded PHP library. Only the browser entry point changes.
	const deployment = join(consumer, "relocated");
	const entry = await readFile(new URL("./php-wasm-composer.mjs", import.meta.url), "utf8");
	await writeFile(join(deployment, "browser.mjs"), entry);
	const vendor = Object.keys(run.deployment).filter(path => path.startsWith("vendor/"));
	await writeFile(join(deployment, "vendor.json"), JSON.stringify(vendor));
	const browser = await browserPhpWasmCorpus({ ...options, deployment });
	assert.equal(browser.executableSha256, run.browserSha256);
	const calls = [...run.executions, ...browser.executions.map(call => ({ ...call, arrangement: "composer" }))];
	const contexts = calls.map(call => [call.realm, call.arrangement, call.loading, call.mode].join("/"));
	assert.equal(contexts.length, 16);
	for(const host of ["node/embedded", "node/composer", "chromium/bundled", "chromium/composer"])
	for(const loading of ["startup", "lazy"])
	for(const mode of ["weak", "strict"])
		assert.ok(contexts.includes([host, loading, mode].join("/")));
	for(const { observation, phases, loading } of calls)
	{
		assert.deepEqual(observation, calls[0].observation);
		assert.deepEqual(phases.map(step => step.stage), ["ready", "autoload", "invalid", "complete"]);
		if(loading === "lazy") assert.deepEqual(phases[2].libraries, []);
		assert.ok(phases[3].libraries.length >= 2);
	}
	console.log(JSON.stringify({
		name, route, receiptSha256: sha256(await readFile(receiptPath))
		, archives: receipt.packages.flatMap(pkg => pkg.artifacts)
		, bindingIrSha256: run.component.bindingIrSha256
		, apiSha256: run.deployment["vendor/" + settings.composer.name + "/src/Api.php"].sha256
		, host: run.host.archiveSha256
		, chromium: run.browserVersion, browserSha256: run.browserSha256
		, sources: run.consumerSources
		, composerEntrySha256: sha256(entry), driverSha256: run.driverSha256
		, calls: contexts
		, observation: calls[0].observation
	}, null, 2));
}
catch(error)
{
	if(error.details) console.error(error.details);
	throw error;
}
finally
{
	await rm(consumer, { recursive: true, force: true });
}
