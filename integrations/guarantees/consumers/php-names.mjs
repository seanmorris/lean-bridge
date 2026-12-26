/** @file Verify editor help and calls against a clean offline Composer installation. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { brickMathRepository, composerFileUrl } from "../../../tests/helpers/brick-math.mjs";

const root = resolve(process.argv[2]);
const receiptPath = join(root, "package-set-receipt.json");
const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
const pkg = receipt.packages.find(p => p.target === "php-native" && p.ecosystem === "composer");
const route = process.argv[3];
if(route !== undefined) assert.ok(["ordinary", "reviewed"].includes(route));
const example = process.argv[4] ?? "intervals";
const ownership = example === "borrow" || example === "transfer";
assert.ok(ownership || ["intervals", "callbacksubtypes"].includes(example));
assert.equal(pkg.name, route ? "example/" + example : "lean-bridge/onboarding-small");
assert.equal(pkg.artifacts.length, 1);
const [archive] = pkg.artifacts;
const zip = join(root, archive.path);
const metadata = JSON.parse(execFileSync("unzip", ["-p", zip, "composer.json"]));
assert.equal(metadata.name, pkg.name);
assert.equal(metadata.version, pkg.version);
const cwd = await mkdtemp(join(tmpdir(), "lean-php-names-"));
try
{
	const composer = {
		require: { [pkg.name]: pkg.version }
		, repositories: [
			{ type: "package", package: { ...metadata, dist: { type: "zip", url: composerFileUrl(zip) } } }
			, await brickMathRepository(join(cwd, "feed"))
			, { "packagist.org": false }
		]
	};
	await writeFile(join(cwd, "composer.json"), JSON.stringify(composer));
	execFileSync(process.env.LEAN_BRIDGE_COMPOSER ?? "composer", [
		"install", "--no-plugins", "--no-scripts", "--no-interaction", "--no-progress"
	], { cwd, env: { ...process.env, COMPOSER_HOME: join(cwd, "composer-home"), COMPOSER_DISABLE_NETWORK: "1" } });
	const api = await readFile(join(cwd, "vendor", pkg.name, "src/Api.php"));
	assert.deepEqual(api, execFileSync("unzip", ["-p", zip, "src/Api.php"]));
	const source = ownership ? "ownership" : route ? example : "names";
	const client = await readFile(new URL("./php-" + source + ".php", import.meta.url), "utf8");
	const audit = process.argv[5] === "--audit" ? await readFile(new URL("rejections.php", import.meta.url), "utf8") : null;
	assert.match(client, /^<\?php\ndeclare\(strict_types=0\);/u);
	const calls = [];
	for(const strict of [0, 1])
	{
		const code = client.replace("strict_types=0", "strict_types=" + strict);
		await writeFile(join(cwd, "client.php"), code);
		const result = execFileSync(process.env.LEAN_BRIDGE_PHP ?? "php", [
			"-d", "ffi.enable=true", "client.php", ...route ? [route, example] : []
		], { cwd, encoding: "utf8" });
		const call = { strict, clientSha256: sha256(code), ...JSON.parse(result) };
		if(audit)
		{
			const probe = audit.replace("strict_types=0", "strict_types=" + strict);
			await writeFile(join(cwd, "reject.php"), probe);
			const checks = execFileSync(process.env.LEAN_BRIDGE_PHP ?? "php", [
				"-d", "ffi.enable=true", "reject.php", route, example
			], { cwd, encoding: "utf8" });
			call.audit = { probeSha256: sha256(probe), ...JSON.parse(checks) };
		}
		if(example === "callbacksubtypes")
		{
			const original = await readFile(new URL("../../../tests/fixtures/callback-subtype-consumers/php-native.php", import.meta.url), "utf8");
			const compatibility = original.replace("strict_types=0", "strict_types=" + strict);
			assert.ok(compatibility.includes("declare(strict_types=" + strict + ");"));
			await writeFile(join(cwd, "original.php"), compatibility);
			const output = execFileSync(process.env.LEAN_BRIDGE_PHP ?? "php", [
				"-d", "ffi.enable=true", "original.php"
			], { cwd, encoding: "utf8" });
			assert.equal(output.trim(), "callback-subtype-remaining-ok:14");
			call.compatibility = { clientSha256: sha256(compatibility), checks: 14 };
		}
		if(ownership)
		{
			const file = "../../../tests/fixtures/structured-types/owned-installed-php-" + example + "s.php";
			const original = await readFile(new URL(file, import.meta.url), "utf8");
			const compatibility = original.replace("strict_types=1", "strict_types=" + strict);
			assert.ok(compatibility.includes("declare(strict_types=" + strict + ");"));
			await writeFile(join(cwd, "original.php"), compatibility);
			const observed = JSON.parse(execFileSync(process.env.LEAN_BRIDGE_PHP ?? "php", [
				"-d", "ffi.enable=true", "original.php"
			], { cwd, encoding: "utf8" }));
			assert.equal(observed.heldOriginalError, true);
			assert.equal(observed.ordinaryAutoload, true);
			if(example === "transfer") assert.equal(observed.checks, 277);
			else assert.ok(observed.checks >= 150);
			assert.ok(observed.functions.includes(call.operation));
			call.compatibility = { clientSha256: sha256(compatibility), ...observed };
		}
		calls.push(call);
	}
	if(ownership) assert.deepEqual(calls[0].compatibility.functions, calls[1].compatibility.functions);
	console.log(JSON.stringify({
		package: pkg.name, version: pkg.version, archive, route
		, receiptSha256: sha256(await readFile(receiptPath)), apiSha256: sha256(api)
		, profiles: receipt.profiles, calls
	}, null, 2));
}
finally
{
	await rm(cwd, { recursive: true, force: true });
}
