/** @file Check installed plain C, GMP C and C++ variant packages with unmodified stock linker settings. */
import assert from "node:assert/strict";
import {access,link,mkdir,readFile,realpath,rename,rm,symlink} from "node:fs/promises";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {verifyNativeFiles} from "../../src/build/native-artifacts.mjs";
import {runCopied} from "./copied-fixture-install.mjs";
import {ownedProviderPaths} from "./owned-native-relocation.mjs";
import {compileStockCallers} from "./stock-native-callers.mjs";

/**
 * Verify counts and the mapped files named by the running process, independent of ld.so --list.
 *
 * @param stdout - The unchanged public caller's report.
 * @param sdk - The only admissible package prefix.
 * @param files - Manifest of installed bytes.
 * @param profile - C or C++.
 * @param required - All package libraries expected to be loaded.
 */
export async function variantRun(stdout,sdk,files,profile,required)
{
	assert.ok(stdout.endsWith("\n"));
	const [first,...lines]=stdout.slice(0,-1).split("\n"),cpp=profile==="cpp";
	const pattern=cpp?/^variant-ok:(\d+):(\d+):(\d+):(\d+)$/u:/^c-variant-ok:(\d+):(\d+):(\d+)$/u;
	const counts=pattern.exec(first);assert.ok(counts,first);
	const [checks,calls,rejected,allocationFailures]=counts.slice(1).map(Number);
	assert.ok(checks>(cpp?10000:1000)&&calls>(cpp?1000:100)&&rejected>=(cpp?9:1));
	if(cpp)assert.ok(allocationFailures>10);
	const paths=[];
	for(const line of lines)
	{
		assert.ok(line.startsWith("library:/"));const file=await realpath(line.slice(8)),name=basename(file);
		assert.equal(file,join(sdk,"lib",name),"Foreign mapped variant library");paths.push(name);
	}
	assert.deepEqual(paths.sort(),required);
	const loadedLibraries=paths.map(n=>({path: "lib/"+n,...files["lib/"+n]}));
	return {checks,calls,rejected,...cpp?{allocationFailures}:{},loadedLibraries};
}

/**
 * Move the whole installed SDK without relinking, then make the old prefix a viable but incorrect provider.
 *
 * @param options - Test-owned root, original public caller, profile, package and verified manifest.
 * @param options.root - Downstream scratch directory.
 * @param options.profile - C or C++.
 * @param options.pkg - Exact installed package-set entry.
 * @param options.source - Unaltered variant caller.
 * @param options.installed - Original installation prefix.
 * @param options.manifest - Verified file inventory and public build metadata.
 * @param options.libraryCount - Expected number of mapped SDK libraries for this transport.
 */
export async function exerciseVariantSdk({root,profile,pkg,source,installed,manifest,libraryCount})
{
	const tools=join(root,"tools"),moved=join(root,"moved sdk"),runs=[],stages={},binaries={};
	const names=["variant-pkg","variant-config"];
	const required=Object.keys(manifest.files).filter(k=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)).map(k=>basename(k)).sort();
	assert.equal(required.length,libraryCount);await mkdir(tools);
	for(const tool of ["as","ld"])await symlink("/usr/bin/"+tool,join(tools,tool));
	await compileStockCallers(root,installed,{manifest,pkg,source,profile,prefix: "variant"});await rm(tools,{recursive: true});
	let baseline;
	for(const stage of ["installed","moved","reoccupied"])
	{
		const sdk=stage==="installed"?installed:moved;
		if(stage==="moved")
		{
			await rename(installed,moved);await assert.rejects(access(installed),{code: "ENOENT"});
		}
		if(stage==="reoccupied")
		{
			await mkdir(join(installed,"lib"),{recursive: true});
			for(const name of required)await link(join(moved,"lib",name),join(installed,"lib",name));
		}
		stages[stage]={};
		for(const name of names)
		{
			const bin=join(sdk,"bin",name),id=sha256(await readFile(bin));if(stage==="installed")binaries[name]=id;else assert.equal(id,binaries[name]);
			const elf=(await runCopied("/usr/bin/readelf",["-dW",bin],root)).stdout;
			assert.deepEqual([...elf.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
			const trace=(await runCopied("/lib64/ld-linux-x86-64.so.2",["--list",bin],root)).stdout;
			const providers=await ownedProviderPaths(trace,sdk,root,manifest.files,required),result=await runCopied(bin,[],root);assert.equal(result.stderr,"");
			const run=await variantRun(result.stdout,sdk,manifest.files,profile,required);
			if(!baseline)baseline=run;else assert.deepEqual(run,baseline);
			stages[stage][name]={providers,run};
			if(stage!=="installed"&&name==="variant-pkg")runs.push(run);
		}
	}
	assert.deepEqual(stages.moved,stages.reoccupied);await verifyNativeFiles(moved,manifest.files);
	return {runs,executableSha256: binaries["variant-pkg"],deployment: {binaries,stages}};
}
