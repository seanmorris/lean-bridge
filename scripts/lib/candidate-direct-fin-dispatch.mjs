/** @file Additional symbol-counter observation, separate from the public application runs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

export const directFinCDispatch=[
	["start",0,[0,0,0,0,0,0]],["public-valid-mirror",0,[1,0,0,1,0,0]]
	, ["public-invalid-mirror",1,[1,0,0,1,0,0]]
	, ["public-invalid-impossible",1,[1,0,0,1,0,0]]
	, ["public-invalid-label",1,[1,0,0,1,0,0]]
	, ["public-valid-label",0,[1,0,1,1,0,1]]
	, ["raw-invalid-mirror",1,[1,0,1,2,0,1]]
	, ["raw-invalid-impossible",1,[1,0,1,2,1,1]]
	, ["raw-valid-mirror",1,[2,0,1,3,1,1]]
	, ["raw-invalid-mirror-large",1,[2,0,1,4,1,1]]
];

/**
 * Observe a valid public dispatch and verify invalid public values never enter the typed Lean function.
 *
 * @param options - C consumer directory and compiler inputs.
 * @param options.load - Load a helper from the immutable product checkout.
 * @param options.consumer - Root of the installed consumer.
 * @param options.pkg - Package record from the release receipt.
 * @param options.leanPrefix - Path to the producer's Lean installation.
 */
export async function observeDirectFinC({load,consumer,pkg,leanPrefix})
{
	const root=join(consumer,"c"),installed=join(root,pkg.name+"-"+pkg.version+"-c");
	const manifest=JSON.parse(await readFile(join(installed,"lean-bridge-package.json")));
	const {copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
	const {nativeFinDispatchColumns: columns,nativeFinDispatchInterposer,nativeFinDispatchProbe}=await load("tests/helpers/native-fin-consumers.mjs");
	const instrument=nativeFinDispatchInterposer(),source=nativeFinDispatchProbe(),preload=join(root,"libdispatch.so");
	const env={...copiedCleanEnvironment,PATH: join(root,"tools"),PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig"),PKG_CONFIG_PATH: ""};
	await writeFile(join(root,"interposer.c"),instrument,{flag: "wx"});await writeFile(join(root,"probe.c"),source,{flag: "wx"});
	const flags=(await runCopied("/usr/bin/pkg-config",["--cflags","--libs",manifest.pkgConfig],root,env)).stdout.trim().split(/\s+/u);
	const strict=["-std=c11","-Wall","-Wextra","-Werror"];
	await runCopied("/usr/bin/cc",[...strict,"-shared","-fPIC","interposer.c","-o",preload],root,env);
	await runCopied("/usr/bin/cc",[...strict,"-isystem",join(leanPrefix,"include"),"probe.c",...flags,"-lleanshared","-o","probe"],root,env);
	const {stdout,stderr}=await runCopied(join(root,"probe"),[],root,{...copiedCleanEnvironment,LD_PRELOAD: preload});assert.equal(stderr,"");
	const observed=stdout.trimEnd().split("\n").map(line=>{const [step,status,...counts]=line.split(" ");return [step,Number(status),counts.map(Number)];});
	assert.deepEqual(observed,directFinCDispatch);
	return {columns,observed,probeSha256: sha256(source),interposerSha256: sha256(instrument),executableSha256: sha256(await readFile(join(root,"probe")))};
}
