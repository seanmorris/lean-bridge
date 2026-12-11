/** @file Execute the same application-provided functions and Ticket exchanges from each installed native interface. */
import assert from "node:assert/strict";
import {access,link,mkdir,readFile,rename,rm,symlink} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {verifyNativeFiles} from "../../src/build/native-artifacts.mjs";
import {copiedCleanEnvironment,runCopied} from "./copied-fixture-install.mjs";
import {ownedProviderPaths} from "./owned-native-relocation.mjs";
import {compileStockCallers} from "./stock-native-callers.mjs";

/**
 * Compile before moving; keep the C/POSIX loader argument observational (the fixture uses RTLD_NOLOAD).
 *
 * @param root - Private installation trial.
 * @param installed - Verified extracted SDK prefix.
 * @param manifest - Metadata from this exact installed archive.
 * @param pkg - Prepared release entry.
 */
export async function exerciseTariffSdk(root,installed,manifest,pkg)
{
	const cpp=pkg.target==="cpp",wit=pkg.target==="wit-wasi";
	const filenames=cpp?["tariff-application.cpp","tariff-cpp-probe.cpp"]:["tariff-application-function.c","tariff-ticket-exchange.c","tariff-application-observer.c"];
	const units=Object.fromEntries(await Promise.all(filenames.map(async n=>[n,await readFile(resolve("tests/fixtures/structured-types",n))])));
	const sources=Object.fromEntries(Object.entries(units).map(([n,b])=>[n,sha256(b)]));
	const tools=join(root,"tools");await mkdir(tools);for(const n of ["as","ld"])await symlink("/usr/bin/"+n,join(tools,n));
	await verifyNativeFiles(installed,manifest.files);
	const project=await compileStockCallers(root,installed,{manifest,pkg,units,defines: cpp?[]:[wit?"TARIFF_WIT":"TARIFF_NATIVE_C"],loader: true,profile: cpp?"cpp":"c",prefix: "tariff"});
	await rm(tools,{recursive: true});
	const expected=cpp?["expired","forwarded:42","forward","after-failure:43","nested","ticket:42:43","ticket42","ticket:71:72","ticket71","fresh","identities:1,1,1,1,1,1,0"]:["expired:1","forward:1","reply:1","nested:1","failure:1","control:1","exchange:42:43","ticket42:1","exchange:71:72","ticket71:1","afterShutdown:0"];
	const binaries={},stages={},moved=join(root,"moved sdk"),libs=Object.keys(manifest.files).filter(p=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)).map(p=>basename(p)).sort();
	assert.equal(libs.length,wit?6:5);for(const n of ["libgmp.so.10","liblean_bridge_native.so","libleanshared.so"])assert.ok(libs.includes(n));if(wit)assert.ok(libs.includes("libwasmtime.so"));
	const methods={},output=expected.join("\n"),env={...copiedCleanEnvironment,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
	for(const stage of ["installed","moved","reoccupied"])
	{
		const sdk=stage==="installed"?installed:moved;
		if(stage==="moved")
		{await rename(installed,moved);await assert.rejects(access(installed),{code: "ENOENT"});}
		if(stage==="reoccupied")
		{
			await mkdir(join(installed,"lib"),{recursive: true});for(const n of libs)await link(join(moved,"lib",n),join(installed,"lib",n));
		}
		stages[stage]={};
		for(const [method,exe] of [["pkgConfig","tariff-pkg"],["cmake","tariff-config"]])
		{
			const file=join(sdk,"bin",exe),id=sha256(await readFile(file));if(stage==="installed")binaries[method]=id;else assert.equal(id,binaries[method]);
			const elf=(await runCopied("/usr/bin/readelf",["-dW",file],root)).stdout;
			assert.deepEqual([...elf.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
			const trace=(await runCopied("/lib64/ld-linux-x86-64.so.2",["--list",file],root,env)).stdout;
			const providers=await ownedProviderPaths(trace,sdk,root,manifest.files,libs);
			const result=await runCopied(file,cpp?[]:[join(sdk,"lib/liblean_bridge_native.so")],root,env);assert.equal(result.stderr,"");assert.equal(result.stdout,output+"\n");
			stages[stage][method]={providers,stdout: sha256(result.stdout)};methods[method]={clientSha256: id,output};
		}
	}
	assert.deepEqual(stages.moved,stages.reoccupied);await verifyNativeFiles(moved,manifest.files);
	const cmakeSha256=sha256(project);if(cpp)sources["CMakeLists.txt"]=cmakeSha256;
	return {sources,methods,clientSha256: binaries.pkgConfig,output,deployment: {binaries,stages,cmakeSha256}};
}
