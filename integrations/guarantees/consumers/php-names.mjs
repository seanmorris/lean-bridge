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
assert.equal(pkg.name, route ? "example/intervals" : "lean-bridge/onboarding-small");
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
	const client = await readFile(new URL(route ? "./php-intervals.php" : "./php-names.php", import.meta.url), "utf8");
	assert.match(client, /^<\?php\ndeclare\(strict_types=0\);/u);
	const calls = [];
	for(const strict of [0, 1])
	{
		const code = client.replace("strict_types=0", "strict_types=" + strict);
		await writeFile(join(cwd, "client.php"), code);
		const result = execFileSync(process.env.LEAN_BRIDGE_PHP ?? "php", [
			"-d", "ffi.enable=true", "client.php", ...route ? [route] : []
		], { cwd, encoding: "utf8" });
		calls.push({ strict, clientSha256: sha256(code), ...JSON.parse(result) });
	}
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
