/** @file Compile and execute the strict TypeScript consumer against an exact offline npm handoff. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir,mkdtemp,readFile,realpath,rename,rm,symlink,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { verifyComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";
import { fieldPackages } from "./candidate-npm-corpus.mjs";
import { checkFieldCalls } from "./candidate-npm-field-positions.mjs";
import { dependentPackage,dependentOutcome } from "./candidate-dependent-contract.mjs";
import {specializedPackage,specializedNode} from "./candidate-specialization.mjs";
import {finPackage,finOutcome} from "./candidate-npm-fin-callbacks.mjs";

/**
 * Only Node is on PATH; npm receives explicit offline archives and a new empty cache.
 * The TypeScript compiler is a downstream tool. Nothing elaborates or compiles Lean.
 *
 * @param handoff - Directory containing the original component and runtime tarballs.
 * @param pkg - Reviewed fixture package.
 * @param identity - Run the direct callable identity and lifetime consumer.
 */
export async function runStrictNpmCaller(handoff,pkg = "records",identity = false)
{
	return runInstalledTsCaller(handoff,pkg,identity,null);
}

/**
 * Run the strict caller after npm resolved the component's dependency by name.
 *
 * @param handoff - Authenticated successor component and runtime archives.
 * @param pkg - One of the original corpus packages.
 * @param install - Offline installer which validates every installed file.
 * @param [identity] - Compile and execute the direct callback ownership client instead of the general callable client.
 */
export function runStrictResolvedNpmCaller(handoff,pkg,install,identity=false)
{
	assert.ok((Object.hasOwn(fieldPackages,pkg)||["callables","structured","records","structuralsubtypes","host-null-demo","direct-proof-erasure","optional-parameters","callbacksubtypes","callbackcheckedrecords",dependentPackage,specializedPackage,finPackage].includes(pkg))&&typeof install==="function");
	assert.ok(!identity||pkg==="callables");
	return runInstalledTsCaller(handoff,pkg,identity,null,install);
}

/**
 * Execute strict TS for a full or result-only nested checked-record package.
 *
 * @param handoff - Original offline package pair.
 * @param mode - Installed API selection.
 * @param [install] - Optional component-by-name installer for a downstream application.
 */
export function runStrictNestedCaller(handoff,mode,install)
{
	assert.ok(["full","result-only"].includes(mode));
	if(install!==undefined)assert.equal(typeof install,"function");
	return runInstalledTsCaller(handoff,"nestedcheckedrecords",false,mode,install);
}

/**
 * Exercise all ten legal digits and the two adjacent illegal values in an installed Packet.
 *
 * @param handoff - Original full-API nested checked-record package pair.
 * @param [install] - Optional component-by-name installer for a downstream application.
 */
export function runStrictFinFieldCaller(handoff,install)
{
	if(install!==undefined)assert.equal(typeof install,"function");
	return runInstalledTsCaller(handoff,"nestedcheckedrecords",false,"fin-field",install);
}

/**
 * Observe the keys of an actual proof-backed callback argument and returned record,
 * and pass proof-free replies through the installed Lean constructor.
 *
 * @param handoff - Archived checked-record component and runtime.
 * @param [install] - Resolve only the public component from a closed registry for the stock gate.
 */
export function runStrictCallbackProofCaller(handoff,install)
{
	if(install!==undefined)assert.equal(typeof install,"function");
	return runInstalledTsCaller(handoff,"callbackcheckedrecords",false,"callback-proof",install);
}

/**
 * Compile the checked weight field caller and execute it again after moving the named installation.
 *
 * @param handoff - Original checked-record release.
 * @param install - Offline component-by-name installer.
 */
export function runStrictWeightCaller(handoff,install)
{
	assert.equal(typeof install,"function");return runInstalledTsCaller(handoff,"callbackcheckedrecords",false,"callback-weight",install);
}

/**
 * Compile the selected downstream program and check its observed result before recording the package identity.
 *
 * @param handoff - Offline npm handoff directory.
 * @param pkg - Package name.
 * @param identity - Select the direct callable identity program.
 * @param nestedMode - Nested record program, if selected.
 * @param install - Optional verified component-only installation.
 */
async function runInstalledTsCaller(handoff,pkg,identity,nestedMode,install=null)
{
	const dir = await realpath(handoff), receiptPath = join(dir,"component-package-receipt.json");
	const checked = await verifyComponentPackageReceipt({receiptPath});
	const isField = Object.hasOwn(fieldPackages,pkg);
	const isProof=pkg==="direct-proof-erasure";
	const contract=["host-null-demo","optional-parameters","callbacksubtypes","callbackcheckedrecords","structuralsubtypes",dependentPackage,specializedPackage,finPackage].includes(pkg);
	assert.ok(nestedMode || isField || isProof || contract || ["records","callables","structured"].includes(pkg));
	assert.equal(checked.package,pkg+"@1.0.0");
	const receipt = JSON.parse(await readFile(receiptPath));
	const files = new URL("../../tests/fixtures/candidate-npm-consumers/",import.meta.url);
	if(identity) assert.equal(pkg,"callables");
	const fixture=["callback-proof","callback-weight"].includes(nestedMode) ? nestedMode : nestedMode ? "nested-"+nestedMode : identity ? "callable-identity" : pkg;
	const caller = await readFile(new URL(fixture+".ts",files));
	const helperName = isField ? "field-check" : "callback-check";
	const helper = pkg==="records" || isProof || contract || identity || nestedMode ? null : await readFile(new URL(helperName+".ts",files));
	const npm = await realpath(join(dirname(process.execPath),"npm")), tsc = createRequire(import.meta.url).resolve("typescript/lib/tsc");
	const root = await mkdtemp(join(tmpdir(),"lb-installed-ts-records-"));
	try
	{
		const resolved=install?await install(root,dir,pkg):null;
		const bin = join(root,"bin"); await mkdir(bin); await symlink(process.execPath,join(bin,"node"));
		const env = {PATH: bin,HOME: root,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false",npm_config_offline: "true"};
		const run = (args,cwd=root)=>execFileSync(process.execPath,args,{cwd,env,encoding: "utf8",timeout: 90000}).trim();
		const manifest=install?JSON.parse(await readFile(join(root,"package.json"))):{private: true};
		await writeFile(join(root,"package.json"),canonicalJson({...manifest,type: "module"}));
		await writeFile(join(root,"caller.ts"),caller);
		if(helper) await writeFile(join(root,helperName+".ts"),helper);
		if(!install)run([npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(root,"cache"),join(dir,receipt.runtime.archive),join(dir,receipt.package.archive)]);
		// Do not let the choice of scratch filesystem pull ambient @types from ancestor workspaces.
		// Imported package declarations and the complete standard library are still type-checked.
		await writeFile(join(root,"tsconfig.json"),canonicalJson({compilerOptions: {
			strict: true,skipLibCheck: false,target: "ES2022",module: "NodeNext"
			, lib: ["ES2022","DOM","ESNext.Disposable"],types: []
		}
		, files: ["caller.ts"]}));
		run([tsc,"--project","tsconfig.json"]);
		const result = JSON.parse(runCleanStockApplication(process.execPath,["caller.js"],{cwd: root,env,timeout: 90000}));
		if(pkg===dependentPackage) assert.deepEqual(result,dependentOutcome);
		else if(pkg===finPackage) assert.deepEqual(result,finOutcome);
		else if(pkg===specializedPackage) assert.deepEqual(result,specializedNode);
		else if(pkg==="structuralsubtypes")assert.deepEqual(result,{valid: String(1n<<100n),rejected: true,recovered: "1"});
		else if(nestedMode==="callback-proof")
			assert.deepEqual(result,{argument: ["hi","lo"],result: ["hi","lo"],entries: 1,replyWidth: "7",rejected: true,recovery: "0"});
		else if(nestedMode==="callback-weight")
			assert.deepEqual(result,{valid: "3",zeroWeight: true,aboveLimit: true,recovered: "0",disposed: true});
		else if(pkg==="callbacksubtypes" || pkg==="callbackcheckedrecords")
		{
			const subtype=pkg==="callbacksubtypes";
			assert.deepEqual(result,{argument: subtype ? "1" : "1,3",reply: subtype ? "2" : "4",recovered: subtype ? "3" : "4",badReply: true,badArgument: true});
		}
		else if(nestedMode==="fin-field") assert.deepEqual(result,{accepted: 10,unchanged: 10,refused: ["-1","10"],recovered: "11",outputDigits: ["0","0"]});
		else if(nestedMode)
		{
			const expected={fields: ["digit","word"],digits: ["0","0"],words: ["5","6"]};
			assert.deepEqual(result,nestedMode==="full" ? {...expected,rejected: ["proof","digit","word","relation"],recovered: "3",nested: "13"} : {...expected,noInput: true});
		}
		else if(identity) assert.deepEqual(result,{calls: 2,values: [4294967295,7,9],expired: true,disposed: true,recovered: 42});
		else if(pkg==="records")
		{
			const expected = ["unit","flag","u8","u16","u32","u64","i8","i16","i32","i64","natural","integer","f32","f64","text","bytes","char","usize","isize"];
			assert.deepEqual(result,{fields: expected,rejectedFields: expected,emptyArray: true,nestedArrays: true,independentCopies: true});
		}
		else if(isField) checkFieldCalls(pkg,result);
		else if(isProof) assert.deepEqual(result,{arity: 1,values: [0,1,0x7fffffff,0xffffffff],rejected: 4,recovered: 42});
		else if(pkg==="host-null-demo") assert.deepEqual(result,{positions: 5,nestedOptionDistinct: true,calls: 2,invalid: 6,recovered: 17});
		else if(pkg==="optional-parameters") assert.deepEqual(result,{defaults: 7,invalid: 5,recovered: 11});
		else
		{
			const names = pkg==="callables" ? ["unit","bool","uint8","uint16","uint32","uint64","int8","int16","int32","int64","nat","int","float32","float64","string","bytes","char","usize","isize"] : ["array","list","option","result","tuple","record","alias","variant","recursive"];
			assert.deepEqual(result.map(row=>row.name),names);
			for(const row of result)
			{
				assert.ok(row.valid >= (row.name==="unit" ? 1 : 2));
				assert.equal(row.invalidInput,true); assert.equal(row.invalidReply,true);
			}
		}
		const declaration = await readFile(join(root,"node_modules",pkg,"index.d.ts"));
		const emitted=sha256(await readFile(join(root,"caller.js")));
		const emittedHelper=helper?sha256(await readFile(join(root,helperName+".js"))):null;
		if(install)
		{
			const moved=join(root,"moved");await mkdir(moved);
			for(const f of ["node_modules","package.json","caller.js",...helper?[helperName+".js"]:[]])await rename(join(root,f),join(moved,f));
			assert.equal(sha256(await readFile(join(moved,"caller.js"))),emitted);
			if(helper)assert.equal(sha256(await readFile(join(moved,helperName+".js"))),emittedHelper);
			await unlink(join(root,"caller.ts"));assert.deepEqual(JSON.parse(runCleanStockApplication(process.execPath,["caller.js"],{cwd: moved,env,timeout: 90000})),result);
		}
		if(pkg===finPackage&&!install)
		{
			const moved=join(root,"relocated");await mkdir(moved);
			for(const file of ["node_modules","package.json","caller.js"]) await rename(join(root,file),join(moved,file));
			await unlink(join(root,"caller.ts"));
			assert.equal(sha256(await readFile(join(moved,"caller.js"))),emitted);
			assert.deepEqual(JSON.parse(runCleanStockApplication(process.execPath,["caller.js"],{cwd: moved,env,timeout: 90000})),result);
		}
		return {
			receiptSha256: checked.receiptSha256
			, component: receipt.package.sha256,runtime: receipt.runtime.sha256
			, sourceSha256: sha256(caller),declarationsSha256: sha256(declaration)
			, emittedSha256: emitted
			, ...pkg===finPackage ? {relocated: true} : {}
			, ...install ? {relocated: true,resolved} : {}
			, ...helper ? {helper: sha256(helper),emittedHelper} : {}
			, compilerSha256: sha256(await readFile(join(dirname(tsc),"_tsc.js")))
			, node: process.version,tsc: run([tsc,"--version"]),result
		};
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
}
