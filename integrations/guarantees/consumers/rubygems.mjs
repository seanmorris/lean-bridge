/** @file Check installed platform gems after relocation, without a compiler or registry. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { verifyNativeFiles } from "../../../src/build/native-artifacts.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { copiedCleanEnvironment, runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";

/**
 * Validate the receipt, the installed gem inventory, and the RBS declarations.
 *
 * @param release - Local output from the author build.
 * @param name - Expected distribution name.
 * @param exercise - Consumer assertions on the relocated gem.
 */
export async function exerciseGem(release, name, exercise)
{
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === "rubygems" && p.name === name);
	assert.equal(pkg.role, "component");
	const [archive] = pkg.artifacts;
	const command = process.env.LEAN_BRIDGE_RUBY;
	assert.ok(command, "Set LEAN_BRIDGE_RUBY to an absolute path to MRI Ruby 3.3");
	const root = await mkdtemp(join(tmpdir(), "ruby-consumer-"));
	try
	{
		const dest = join(root, "gems");
		const env = { ...copiedCleanEnvironment, GEM_HOME: dest, GEM_PATH: dest, LEAN_NUM_THREADS: "1" };
		await runCopied(command, [
			"-rrubygems/gem_runner", "-e", "Gem::GemRunner.new.run(ARGV)", "--"
			, "install", "--norc", join(release, archive.path), "--local"
			, "--install-dir", dest, "--no-document"
		], root, env);
		env.GEM_HOME = env.GEM_PATH = join(root, "moved");
		await rename(dest, env.GEM_HOME);
		const ruby = async args => (await runCopied(command, args, root, env)).stdout.trim();
		const installed = await ruby(["-e", "print Gem::Specification.find_by_name(*ARGV).full_gem_path", name, pkg.version]);
		assert.ok(installed.startsWith(env.GEM_HOME + "/gems/"));
		const read = path => readFile(join(installed, path), "utf8");
		const metadata = JSON.parse(await read("lean-bridge/package-receipt.json"));
		assert.equal(metadata.bindingIrSha256, receipt.profiles[0].bindingIrSha256);
		await verifyNativeFiles(installed, metadata.files);
		const source = await read("lib/" + metadata.requirePath + ".rb");
		const sig = "sig/" + metadata.requirePath + ".rbs";
		const rbs = await read(sig);
		const check = ["-rrbs", "-rrbs/cli", "-e", "RBS::CLI.new(stdout: STDOUT, stderr: STDERR).run(ARGV.dup)", "--"];
		await runCopied(command, [...check, "-I", join(installed, "sig"), "validate"], root);
		const test = async (code, helpers = {}) => {
			for(const [file, contents] of Object.entries(helpers))
			{
				assert.match(file, /^[a-z][a-z0-9_-]*\.rb$/u);
				await writeFile(join(root, file), contents, { flag: "wx" });
			}
			await writeFile(join(root, "client.rb"), code);
			return ruby(["client.rb"]);
		};
		return {
			ruby: await ruby(["-e", "print RUBY_VERSION"])
			, rbs: (await runCopied(command, ["-rrbs", "-e", "print RBS::VERSION"], root)).stdout
			, receiptSha256: result.receiptSha256, archive
			, bindingIrSha256: metadata.bindingIrSha256
			, sourceSha256: sha256(source), rbsSha256: sha256(rbs)
			, ...await exercise({ source, rbs, test, read })
		};
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
