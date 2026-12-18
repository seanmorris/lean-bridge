/** @file Give an unchanged candidate test a tap on the package handoff without changing the producer or consumer. */
import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile,mkdir,readFile,readdir,symlink,writeFile } from "node:fs/promises";
import { dirname,join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkPhpWasmHandoff } from "./candidate-php-wasm-handoff.mjs";
import { phpRecursiveNativeProbe,stagePhpRecursiveProbe } from "./candidate-php-recursive-header.mjs";

/**
 * Called after the original copy and before the candidate test sees its return value.
 * Retain only the package set and selected provenance from this same build.
 *
 * @param source - Original release root.
 * @param handoff - The real handoff that the original consumer installs.
 * @param folder - One clean build's fresh evidence directory.
 * @param retain - The pinned candidate's validating package-set copier.
 * @param profile - Select the original 32-bit PHP model only for the PHP-Wasm corpus.
 */
export async function observeJvmHandoff(source,handoff,folder,retain,profile="native")
{
	assert.ok(["native","php-wasm"].includes(profile));
	const modelPath = join(source,profile,"component/model.json"), model = JSON.parse(await readFile(modelPath));
	const subreceipt=join(source,"packages/php-wasm/php-wasm-package-set.json");
	if(profile==="php-wasm")
		checkPhpWasmHandoff(model,JSON.parse(await readFile(subreceipt)),JSON.parse(await readFile(join(handoff,"package-set-receipt.json"))).packages);
	const project = join(dirname(source),"project"), inputs = await readdir(project);
	const reviewed = model.sourceIdentity.reviewedBindingIr;
	const contracts = inputs.filter(p=>p.endsWith(".binding-ir.json"));
	assert.deepEqual(contracts,reviewed ? [reviewed.path] : []);
	const route = reviewed ? "reviewed-ir" : "ordinary-source", dir = join(folder,route);
	await mkdir(dir);
	await retain(handoff,join(dir,"handoff"));
	await copyFile(modelPath,join(dir,"model.json"),constants.COPYFILE_EXCL);
	if(profile==="php-wasm") await copyFile(subreceipt,join(dir,"php-wasm-package-set.json"),constants.COPYFILE_EXCL);
	for(const path of ["lean-bridge.exports.json",...contracts])
		await copyFile(join(project,path),join(dir,path),constants.COPYFILE_EXCL);
}

/**
 * Copy the test file byte-for-byte into scratch. All relative imports still resolve
 * to candidate files except the explicitly staged test helpers below.
 * The candidate checkout is never written by the observer.
 *
 * @param candidate - Immutable source checkout.
 * @param relative - Reviewed test filename within tests/.
 * @param scratch - Private temporary directory.
 * @param folder - Retention root for one fixture and build.
 * @param namedExample - Repair only the documentation selector for the isolated structured retry.
 * @param profile - Native or PHP-Wasm handoff layout; a test must belong to the selected host.
 * @param [lockedJvmCollection] - Use pinned Maven prerequisites for collections or the explicitly selected repaired corpus.
 * @param [coldPacketPass] - Observe a repaired CLR packet compiler invocation.
 */
export async function stageObservedPackageTest(candidate,relative,scratch,folder,namedExample = false,profile="native",lockedJvmCollection=false,coldPacketPass=null)
{
	assert.ok(["native","php-wasm"].includes(profile));
	if(lockedJvmCollection==="repaired-corpus")
	{assert.equal(profile,"native");assert.ok(["jvm-callables.test.mjs","jvm-structured-callables.test.mjs","jvm-compounds.test.mjs"].includes(relative));}
	else if(lockedJvmCollection)assert.deepEqual([relative,profile],["jvm-collections.test.mjs","native"]);
	assert.match(relative,profile==="php-wasm" ? /^php-wasm-(?:callables|structured-callables|compounds|collections|aliases|variants)\.test\.mjs$/u : /^(?:jvm-[a-z-]+|(?:php|dotnet)-(?:aliases|variants)|(?:dotnet|rust|ruby|python|php|wit)-(?:callables|structured-callables|compounds|collections)|(?:c|cpp)-(?:callables|structured-callables)|php-recursive-callables|perl-recursive-callables|wit-recursive-callable-package|cpp-recursive-callable-package|native-(?:compounds|collections|aliases|lists)|perl-(?:callables|collections|structured-callables))\.test\.mjs$/u);
	const tests = join(scratch,"tests"), helpers = join(tests,"helpers");
	await mkdir(helpers,{recursive: true});
	if(coldPacketPass !== null)
	{
		const {stageColdPacketSources}=await import("./repaired-clr-packet-builds.mjs");
		await stageColdPacketSources(candidate,scratch,folder,relative,coldPacketPass);
	}
	else await symlink(join(candidate,"src"),join(scratch,"src"),"dir");
	const target = join(tests,relative), original = join(candidate,"tests",relative);
	await copyFile(original,target,constants.COPYFILE_EXCL);
	const src = await readFile(target,"utf8");
	const imports = [...src.matchAll(/from ["']\.\/helpers\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]);
	if(["dotnet-aliases.test.mjs","dotnet-variants.test.mjs"].includes(relative))
	{
		const alias=relative==="dotnet-aliases.test.mjs",name=alias?"dotnet-alias-install.mjs":"dotnet-copied-install.mjs",fn=alias?"checkInstalledDotnetAliases":"checkInstalledDotnetValues";
		assert.equal(imports.filter(s=>s===name).length,1);imports.splice(imports.indexOf(name),1);
		const uri=f=>JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",f)).href);
		await writeFile(join(helpers,name),[
			"import {"+fn+" as original} from "+uri(name)+";"
			, "import {copiedCleanEnvironment,runCopied} from "+uri("copied-fixture-install.mjs")+";"
			, "import {observeClrPacket} from "+JSON.stringify(new URL("./candidate-clr-packet-observer.mjs",import.meta.url).href)+";"
			, "export const "+fn+"=options=>observeClrPacket(options,"+JSON.stringify(folder)+",original,runCopied,copiedCleanEnvironment);"
			, ""
		].join("\n"),{flag: "wx"});
	}
	if(["jvm-aliases.test.mjs","jvm-variants.test.mjs"].includes(relative))
	{
		const name="type-corpus-jvm.mjs",fixture=relative.split("-")[1].split(".")[0];
		assert.equal(imports.filter(s=>s===name).length,1);imports.splice(imports.indexOf(name),1);
		const original=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",name)).href);
		const extra=JSON.stringify(new URL("./candidate-jvm-container-fields.mjs",import.meta.url).href);
		await writeFile(join(helpers,name),[
			"import {installedJvmCorpus as run} from "+original+";"
			, "import {extendPacketClient} from "+extra+";"
			, "export function installedJvmCorpus(options){const f=options.fixture;return run({...options,fixture:{...f,captureRuntimeExecutions:true,source:host=>extendPacketClient("+JSON.stringify(fixture)+",host,f.source(host))}});}"
			, ""
		].join("\n"),{flag: "wx"});
	}
	if(lockedJvmCollection || ["jvm-aliases.test.mjs","jvm-variants.test.mjs"].includes(relative))
	{
		const tools="type-corpus-jvm-tools.mjs",exporter=new URL("./candidate-jvm-maven-prerequisites.mjs",import.meta.url).href;
		assert.ok(src.includes('import { prepareJvmCorpusDependencies } from "./helpers/type-corpus-jvm-tools.mjs"'));
		assert.equal(imports.filter(s=>s===tools).length,1);imports.splice(imports.indexOf(tools),1);
		await writeFile(join(helpers,tools),"export {provideLockedMavenDependencies as prepareJvmCorpusDependencies} from "+JSON.stringify(exporter)+";\n",{flag: "wx"});
	}
	if(relative==="perl-recursive-callables.test.mjs")
	{
		const acceptance="perl-recursive-callable-acceptance.mjs",probe="perl-recursive-callable-faults.mjs";
		assert.equal(imports.filter(p=>p===acceptance).length,1);imports.splice(imports.indexOf(acceptance),1);
		const body=await readFile(join(candidate,"tests/helpers",acceptance));await writeFile(join(helpers,acceptance),body,{flag: "wx"});
		imports.push(...[...body.toString().matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]));
		assert.equal(imports.filter(p=>p===probe).length,1);imports.splice(imports.indexOf(probe),1);
		await writeFile(join(helpers,probe),[
			"import {preparePerlRecursiveFaults as original} from "+JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",probe)).href)+";"
			, "import {observeRecursivePerlInstall} from "+JSON.stringify(new URL("./candidate-perl-recursive-install.mjs",import.meta.url).href)+";"
			, "export async function preparePerlRecursiveFaults(options){await observeRecursivePerlInstall(options,"+JSON.stringify(folder)+","+JSON.stringify(join(scratch,"perl-trace-originals"))+"); return original(options);}"
			, ""
		].join("\n"),{flag: "wx"});
	}
	if(relative==="wit-recursive-callable-package.test.mjs")
	{
		const name="wit-recursive-callable-packages.mjs",body=await readFile(join(candidate,"tests/helpers",name));
		assert.equal(src.split('import("./helpers/'+name+'")').length-1,2);
		await writeFile(join(helpers,name),body,{flag: "wx"});
		imports.push(...[...body.toString().matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]));
	}
	if(relative==="php-recursive-callables.test.mjs")
	{
		// Copy the importing chain so Node resolves the staged leaf, not the candidate's realpath.
		for(const helper of ["php-recursive-callable-acceptance.mjs","php-recursive-callable-probes.mjs",phpRecursiveNativeProbe])
		{
			assert.equal(imports.filter(s=>s===helper).length,1);imports.splice(imports.indexOf(helper),1);
			const bytes=await readFile(join(candidate,"tests/helpers",helper)),body=helper===phpRecursiveNativeProbe?stagePhpRecursiveProbe(bytes):bytes;
			await writeFile(join(helpers,helper),body,{flag: "wx"});
			imports.push(...[...body.toString("utf8").matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]));
		}
	}
	// This candidate delegates retention and installation to two helpers. Stage their exact
	// bytes so we can observe the package-set copy and select the labeled documentation example.
	if(relative==="perl-structured-callables.test.mjs")
	{
		for(const n of ["perl-structured-callable-acceptance.mjs","perl-structured-callable-install.mjs"])
		{
			assert.equal(imports.filter(p=>p===n).length,1);
			await copyFile(join(candidate,"tests/helpers",n),join(helpers,n),constants.COPYFILE_EXCL);
			imports.splice(imports.indexOf(n),1);
			const body=await readFile(join(helpers,n),"utf8");imports.push(...[...body.matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)].map(m=>m[1]));
		}
		const fixture="perl-structured-callable-fixture.mjs";assert.equal(imports.filter(p=>p===fixture).length,2);
		while(imports.includes(fixture)) imports.splice(imports.indexOf(fixture),1);
		const uri=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",fixture)).href);
		await writeFile(join(helpers,fixture),[
			"export * from "+uri+";"
			, "import {perlStructuredDocumentationExample as original} from "+uri+";"
			, "import {namedPerlStructuredExample} from "+JSON.stringify(new URL("./candidate-perl-doc-example.mjs",import.meta.url).href)+";"
			, "export const perlStructuredDocumentationExample=guide=>namedPerlStructuredExample(guide,original);"
			, ""
		].join("\n"),{flag: "wx"});
	}
	assert.equal(imports.filter(p=>p==="package-set.mjs").length,1);
	const docsHelper = "jvm-structured-callable-fixture.mjs";
	if(namedExample)
	{
		assert.equal(relative,"jvm-structured-callables.test.mjs"); assert.ok(imports.includes(docsHelper));
		const originalHelper = JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",docsHelper)).href);
		// Delegate all original value, fault and rejection callers. Keep the candidate's
		// filename, entry point and expected stdout; replace only the Markdown fence lookup.
		await writeFile(join(helpers,docsHelper),[
			"import { readFileSync } from 'node:fs';"
			, "import { structuredExampleSource } from "+JSON.stringify(new URL("./candidate-jvm-doc-example.mjs",import.meta.url).href)+";"
			, "import { jvmStructuredCallableExamples as original } from "+originalHelper+";"
			, "export * from "+originalHelper+";"
			, "export function jvmStructuredCallableExamples(profile) {"
			, "  const [example] = original(profile);"
			, "  const guide = readFileSync("+JSON.stringify(join(candidate,"docs/consume")+"/")+"+profile+'.md','utf8');"
			, "  return [{...example, source:structuredExampleSource(guide,profile)}];"
			, "}",""
		].join("\n"),{flag: "wx"});
	}
	const vendorHelper="type-corpus-rust.mjs", rust=relative.startsWith("rust-");
	if(rust)
	{
		assert.ok(imports.includes(vendorHelper));
		// Observe the actual locked vendor closure returned to the offline consumer, not a new fetch.
		const vendor=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",vendorHelper)).href);
		await writeFile(join(helpers,vendorHelper),[
			"import { prepareRustCorpusDependencies as original } from "+vendor+";"
			, "import { copyFile,readFile,writeFile } from 'node:fs/promises';"
			, "import { constants } from 'node:fs';"
			, "import { join } from 'node:path';"
			, "export async function prepareRustCorpusDependencies(input) {"
			, "  const result=await original(input);"
			, "  const model=JSON.parse(await readFile(join(input.directory,'release/native/component/model.json')));"
			, "  const dest=join("+JSON.stringify(folder)+",model.sourceIdentity.reviewedBindingIr?'reviewed-ir':'ordinary-source');"
			, "  if(result.archive!=='rust-dependencies.tar.gz') throw Error('Unexpected Cargo vendor entry');"
			, "  await copyFile(join(input.handoff,result.archive),join(dest,result.archive),constants.COPYFILE_EXCL);"
			, "  await writeFile(join(dest,'vendor.json'),JSON.stringify(result),{flag:'wx'});"
			, "  return result;"
			, "}",""
		].join("\n"),{flag: "wx"});
	}
	const install="copied-fixture-install.mjs",native=/^(?:c-|cpp-|native-(?:compounds|aliases|lists))/u.test(relative),wit=/^wit-(?:structured-)?callables\.test\.mjs$/u.test(relative);
	const perl=relative==="perl-callables.test.mjs";
	if(perl)
	{
		assert.ok(imports.includes(install));const uri=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",install)).href);
		await writeFile(join(helpers,install),[
			"export * from "+uri+";"
			, "import {nativeFixtureEnvironment as original} from "+uri+";"
			, "export function nativeFixtureEnvironment(profiles) {"
			, " const paths=JSON.parse(process.env.LEAN_BRIDGE_PERLS);"
			, " if(paths.length!==4 || new Set(paths).size!==4 || paths.some(p=>!p.startsWith('/'))) throw Error('Expected four explicit Perl paths');"
			, " return {...original(profiles),LEAN_BRIDGE_PERLS:JSON.stringify(paths)};"
			, "}"
		].join("\n"),{flag: "wx"});
	}
	if(native || wit)
	{
		assert.ok(imports.includes(install)); const uri=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",install)).href);
		await writeFile(join(helpers,install),[
			"import {installCopiedConsumer as original} from "+uri+";"
			, "export * from "+uri+";"
			, "import {"+(wit ? "observeWitCaller" : "observeCFamilyConsumer")+" as observe} from "+JSON.stringify(new URL(wit ? "./candidate-wit-relocation.mjs" : "./candidate-c-family-relocation.mjs",import.meta.url).href)+";"
			, "export async function installCopiedConsumer(options) {"
			, "  const observed=await original(options);"
			, "  await observe(options,observed,"+JSON.stringify(folder)+");"
			, "  return observed;"
			, "}",""
		].join("\n"),{flag: "wx"});
	}
	const wasmInstall="copied-fixture-php-wasm.mjs",wasm=profile==="php-wasm" && !["php-wasm-compounds.test.mjs","php-wasm-collections.test.mjs","php-wasm-aliases.test.mjs","php-wasm-variants.test.mjs"].includes(relative);
	if(wasm)
	{
		assert.ok(imports.includes(wasmInstall)); const uri=JSON.stringify(pathToFileURL(join(candidate,"tests/helpers",wasmInstall)).href);
		await writeFile(join(helpers,wasmInstall),[
			"import {installCopiedPhpWasm as original} from "+uri+";"
			, "export * from "+uri+";"
			, "import {readFile} from 'node:fs/promises';"
			, "import {join} from 'node:path';"
			, "import {retainWasmCaller} from "+JSON.stringify(new URL("./candidate-php-wasm-caller.mjs",import.meta.url).href)+";"
			, "export async function installCopiedPhpWasm(options) {"
			, "  const receipt=await readFile(join(options.handoff,'package-set-receipt.json'));"
			, "  const result=await original({...options,fixture:{...options.fixture,attestDeployment:true,removeHandoff:true}});"
			, "  await retainWasmCaller(options,receipt,result,"+JSON.stringify(folder)+");"
			, "  return result;"
			, "}",""
		].join("\n"),{flag: "wx"});
	}
	for(const name of new Set(imports.filter(p=>p!=="package-set.mjs" && !(namedExample && p===docsHelper) && !(rust && p===vendorHelper) && !((native || wit || perl) && p===install) && !(wasm && p===wasmInstall))))
		await symlink(join(candidate,"tests/helpers",name),join(helpers,name));
	const helper = JSON.stringify(pathToFileURL(join(candidate,"tests/helpers/package-set.mjs")).href);
	await writeFile(join(helpers,"package-set.mjs"),[
		"import { copyPackageSetHandoff as copy, retainPackageSetEvidence as retain } from "+helper+";"
		, "import { observeJvmHandoff } from "+JSON.stringify(import.meta.url)+";"
		, "export * from "+helper+";"
		, "export async function copyPackageSetHandoff(source,dest) {"
		, "  const original = await copy(source,dest);"
		, "  await observeJvmHandoff(source,dest,"+JSON.stringify(folder)+",retain,"+JSON.stringify(profile)+");"
		, "  return original;"
		, "}",""
	].join("\n"),{flag: "wx"});
	return target;
}

export {stageObservedPackageTest as stageObservedJvmTest};
