/** @file Compile and execute the strict TypeScript consumer against an exact offline npm handoff. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { verifyComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";

/**
 * Only Node is on PATH; npm receives explicit offline archives and a new empty cache.
 * The TypeScript compiler is a downstream tool. Nothing elaborates or compiles Lean.
 *
 * @param handoff - Directory containing the original component and runtime tarballs.
 */
export async function runStrictRecordCaller(handoff)
{
	const dir = await realpath(handoff), receiptPath = join(dir,"component-package-receipt.json");
	const checked = await verifyComponentPackageReceipt({receiptPath});
	assert.equal(checked.package,"records@1.0.0");
	const receipt = JSON.parse(await readFile(receiptPath));
	const caller = await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/records.ts",import.meta.url));
	const npm = await realpath(join(dirname(process.execPath),"npm")), tsc = createRequire(import.meta.url).resolve("typescript/lib/tsc");
	const root = await mkdtemp(join(tmpdir(),"lb-installed-ts-records-"));
	try
	{
		const bin = join(root,"bin"); await mkdir(bin); await symlink(process.execPath,join(bin,"node"));
		const env = {PATH: bin,HOME: root,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false",npm_config_offline: "true"};
		const run = args=>execFileSync(process.execPath,args,{cwd: root,env,encoding: "utf8",timeout: 90000}).trim();
		await writeFile(join(root,"package.json"),canonicalJson({private: true,type: "module"}));
		await writeFile(join(root,"caller.ts"),caller);
		run([npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(root,"cache"),join(dir,receipt.runtime.archive),join(dir,receipt.package.archive)]);
		run([tsc,"--strict","--skipLibCheck","false","--target","ES2022","--module","NodeNext","--lib","ES2022,DOM,ESNext.Disposable","caller.ts"]);
		const result = JSON.parse(run(["caller.js"])), expected = ["unit","flag","u8","u16","u32","u64","i8","i16","i32","i64","natural","integer","f32","f64","text","bytes","char","usize","isize"];
		assert.deepEqual(result,{fields: expected,rejectedFields: expected,emptyArray: true,nestedArrays: true,independentCopies: true});
		const declaration = await readFile(join(root,"node_modules/records/index.d.ts"));
		return {
			receiptSha256: checked.receiptSha256
			, component: receipt.package.sha256,runtime: receipt.runtime.sha256
			, sourceSha256: sha256(caller),declarationsSha256: sha256(declaration)
			, emittedSha256: sha256(await readFile(join(root,"caller.js")))
			, compilerSha256: sha256(await readFile(join(dirname(tsc),"_tsc.js")))
			, node: process.version,tsc: run([tsc,"--version"]),result
		};
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
}
