/** @file Build native corpus suites serially, with a separate reproducibility comparison for each suite. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,readFile,realpath,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import {pathToFileURL} from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { stageObservedPackageTest } from "./lib/candidate-handoff-observer.mjs";
import { checkCFamilyBuild,nativeCorpusSuites } from "./lib/candidate-c-family-corpus.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { workshopPackageProduct } from "./lib/workshop-package-repair.mjs";
import { phpProbeHeaderWitness,phpRecursiveNativeProbe } from "./lib/candidate-php-recursive-header.mjs";

const installedProfiles=["installed-fields","successor-installed-fields","repaired-installed-fields"];
const [candidate,dest,profile="c-family",only,...extra]=process.argv.slice(2); assert.ok(dest && !extra.length && ["c-family","native-recursive","php-recursive","wit-recursive","perl-recursive","zend-recursive","native-fields","native-container-fields","php-container-fields",...installedProfiles,"php-native","php-wasm","wit-wasi"].includes(profile));
const installed=installedProfiles.includes(profile);
const repairZend=profile==="zend-recursive"&&only==="--repair";
const repairComposer=profile==="php-recursive"&&only==="--repair";
const repairPerl=profile==="perl-recursive"&&only==="--repair";
const repair=repairZend||repairComposer||repairPerl||profile==="repaired-installed-fields"||(["php-native","php-wasm"].includes(profile)&&only==="--repair-all");
const successor=repair||profile==="successor-installed-fields"||(["php-native","php-wasm"].includes(profile)&&only==="--successor-all"),product=repair?workshopPackageProduct:successor?"c601940973e36c37c08b118f29538180f435b2ae":corpusCandidate;
assert.ok(installed ? ["dotnet","rust","ruby","python"].includes(only) : only===undefined || successor || (profile==="wit-wasi" && ["wit-structured-callables","wit-collections"].includes(only)) || (profile==="php-native" && only==="php-collections") || (profile==="php-wasm" && ["php-wasm-collections","php-wasm-aliases","php-wasm-variants"].includes(only)),"Unsupported focused candidate suite");
let suites=nativeCorpusSuites,checkBuild=checkCFamilyBuild;
let testFilter=[];
if(profile==="zend-recursive")
{
	const {zendRecursiveTitle,checkZendRecursiveBuild}=await import("./lib/candidate-zend-recursive-build.mjs");
	suites={"php-wasm-recursive-callable-packages": ["php-wasm","recursive-callables","RECURSIVE_PACKAGE"]};checkBuild=checkZendRecursiveBuild;
	testFilter=["--test-name-pattern=^"+zendRecursiveTitle+"$"];
}
if(profile==="perl-recursive")
{
	const {perlRecursiveTitle,checkPerlRecursiveBuild}=await import("./lib/candidate-perl-recursive-build.mjs");
	suites={"perl-recursive-callables": ["perl","recursive-callables","RECURSIVE_CALLABLE"]};checkBuild=checkPerlRecursiveBuild;
	testFilter=["--test-name-pattern=^"+perlRecursiveTitle+"$"];
}
if(profile==="wit-recursive")
{
	const {witRecursiveTitle,checkWitRecursiveBuild}=await import("./lib/candidate-wit-recursive-build.mjs");
	suites={"wit-recursive-callable-package": ["wit","recursive-callables","RECURSIVE_CALLABLE_INSTALLED"]};checkBuild=checkWitRecursiveBuild;
	testFilter=["--test-name-pattern=^"+witRecursiveTitle+"$"];
}
if(profile==="php-recursive")
{
	const {recursiveComposerTitle,checkRecursiveComposerBuild}=await import("./lib/candidate-recursive-composer.mjs");
	suites={"php-recursive-callables": ["php","recursive-callables","RECURSIVE_CALLABLE"]};checkBuild=checkRecursiveComposerBuild;
	testFilter=["--test-name-pattern=^"+recursiveComposerTitle+"$"];
}
if(profile==="native-recursive")
{
	const {nativeRecursiveSuite,nativeRecursiveTitle,checkNativeRecursiveBuild}=await import("./lib/candidate-native-recursive-build.mjs");
	suites={[nativeRecursiveSuite]: ["cpp","recursive-callables","RECURSIVE_CALLABLE"]};checkBuild=checkNativeRecursiveBuild;
	testFilter=["--test-name-pattern=^"+nativeRecursiveTitle.replaceAll("+","\\+")+"$"];
}
if(profile==="native-container-fields")({nativeContainerFieldSuites: suites}=await import("./lib/candidate-native-container-fields.mjs"));
if(profile==="php-container-fields")
{
	({phpContainerSuites: suites}=await import("./lib/candidate-php-container-fields.mjs"));({checkPhpBuild: checkBuild}=await import("./lib/candidate-php-corpus.mjs"));
}
if(installed)
{
	const {collectionHosts,checkInstalledCollections}=await import("./lib/candidate-installed-collections.mjs");
	suites={[only+"-collections"]: [only,"collections","COLLECTION"]};checkBuild=checkInstalledCollections;
	// The Python file also has an unrelated standalone documentation example. It installs
	// a different component; it is not a third Collections route.
	if(only==="python") testFilter=["--test-name-pattern=^"+collectionHosts.python[2]+"$"];
}
if(profile==="native-fields")
{
	const {checkNativeCollectionBuild}=await import("./lib/candidate-native-collection.mjs");
	suites={"native-collections": ["native","collections","COLLECTION"]};checkBuild=checkNativeCollectionBuild;
}
if(profile==="php-native")
{
	const {phpSuites,checkPhpBuild}=await import("./lib/candidate-php-corpus.mjs");
	const {componentRecordSuites}=await import("./lib/candidate-component-record-fields.mjs");
	const normal=Object.fromEntries(Object.entries(phpSuites).map(([suite,[flag]])=>[suite,["php",suite.slice(4),flag]]));
	const {phpContainerSuites}=await import("./lib/candidate-php-container-fields.mjs");
	suites=successor?{...normal,"php-collections": componentRecordSuites["php-collections"],...phpContainerSuites}:only?{[only]: componentRecordSuites[only]}:normal;
	checkBuild=checkPhpBuild;
}
if(profile==="wit-wasi")
{
	const {witSuites,checkWitBuild}=await import("./lib/candidate-wit-corpus.mjs");
	const {componentRecordSuites}=await import("./lib/candidate-component-record-fields.mjs");
	suites=only ? {[only]: witSuites[only]??componentRecordSuites[only]} : witSuites; checkBuild=checkWitBuild;
}
if(profile==="php-wasm")
{
	const {phpWasmSuites,wasmRecordSuite,checkPhpWasmBuild}=await import("./lib/candidate-php-wasm-build.mjs");
	const {zendPacketSuites}=await import("./lib/candidate-zend-packet-fields.mjs");
	suites=successor?{...phpWasmSuites,"php-wasm-collections": wasmRecordSuite,...zendPacketSuites}:only ? {[only]: zendPacketSuites[only]??wasmRecordSuite} : phpWasmSuites; checkBuild=checkPhpWasmBuild;
}
const cwd=await realpath(candidate),root=resolve(dest);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
assert.equal(git("rev-parse","HEAD").toString().trim(),product); clean(); await mkdir(root);
const failures=[];
for(const [suite,[target,fixture,flag]] of Object.entries(suites))
{
	const dir=join(root,suite),input=git("show",product+":tests/"+suite+".test.mjs"); await mkdir(dir);
	const first=join(dir,"first"),captures=[]; let baseline;
	for(const pass of ["first","second"])
	{
		const folder=join(dir,pass),scratch=await mkdtemp(join(tmpdir(),"lb-native-build-")); await mkdir(folder);
		try
		{
			const staged=profile==="zend-recursive"?await (await import("./lib/candidate-zend-recursive-stage.mjs")).stageZendRecursiveTest(cwd,scratch,folder,repairZend):await stageObservedPackageTest(cwd,suite+".test.mjs",scratch,folder,false,profile==="php-wasm" ? profile : "native");
			assert.deepEqual(await readFile(staged),input);
			if(repairPerl)await (await import("./lib/repaired-perl-recursive-builds.mjs")).stageRecursivePerlCompiler(scratch);
			if(profile==="php-recursive")
			{
				if(repairComposer)await (await import("./lib/repaired-php-recursive-builds.mjs")).stagePhpRecursiveCompiler(scratch);
				const observed=sha256(await readFile(join(scratch,"tests/helpers",phpRecursiveNativeProbe)));
				assert.equal(observed,phpProbeHeaderWitness.staged);
				console.log(suite,pass,"isolated Linux probe:",observed);
			}
			const original=join(cwd,"build",fixture,(profile==="zend-recursive"?"php-wasm-packages":profile==="wit-recursive"?"wit-packages":profile==="php-recursive"?"php-recursive":target==="php"?"php-native":target)+".json"); await assert.rejects(access(original),{code: "ENOENT"});
			console.log(suite,pass,"started"); const tap=await open(join(folder,"run.tap"),"wx");
			try
			{
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",...testFilter,staged],{
					cwd
					, env: {...process.env,TMPDIR: scratch,...repairZend?{LEAN_BRIDGE_ZEND_RECURSIVE_CAPTURES: scratch}:{},...repairComposer?{LEAN_BRIDGE_COMPOSER_RECURSIVE_CAPTURES: scratch}:{},...repairPerl?{LEAN_BRIDGE_PERL_RECURSIVE_CAPTURES: scratch}:{},["LEAN_BRIDGE_"+target.toUpperCase().replaceAll("-","_")+"_"+flag+"_TEST"]: "1"}
					, stdio: ["ignore",tap.fd,tap.fd]
				});
			}
			finally
			{ await tap.close(); }
			await rename(original,join(folder,"report.json"));
			const rows=await checkBuild(folder,suite);
			if(repairZend||repairComposer||repairPerl)
			{
				const builds=await Promise.all(rows.map(r=>readFile(join(scratch,r.path+".json")).then(JSON.parse)));
				captures.push({pass,builds});console.log("Recursive "+(repairZend?"Zend":repairPerl?"CPAN":"Composer")+" "+pass+" author calls "+sha256(canonicalJson(builds)));
			}
			if((profile==="php-wasm"||(successor&&profile==="php-native"))&&["aliases","variants"].includes(fixture))
			{
				const {checkContainerAuthor}=await import("./lib/candidate-native-container-author.mjs");
				const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers",n+".mjs")).href);
				for(const r of rows)assert.equal(await checkContainerAuthor(fixture,r.path,join(folder,r.path),git,helper,profile,product),r.sourceTree);
			}
			if(pass==="first") baseline=rows;
			else
			{
				assert.deepEqual(rows,baseline,"Independent builds or installed observations disagree: "+suite);
				if(repairZend)(await import("./lib/repaired-zend-recursive-builds.mjs")).checkRecursiveZendBuilds(captures,rows);
				if(repairComposer)(await import("./lib/repaired-php-recursive-builds.mjs")).checkRecursiveComposerCaptures(captures,rows);
				if(repairPerl)(await import("./lib/repaired-perl-recursive-builds.mjs")).checkRecursivePerlCaptures(captures,rows);
				// Drop only this fresh second build's identical archive after both bytes and execution match.
				if(profile!=="php-wasm" && profile!=="zend-recursive")
				{
					for(const row of rows)for(const a of profile==="perl-recursive"?Object.values(row.packages).map(p=>p.archive):[row.archive])await unlink(join(folder,row.path,"handoff",a.path));
					assert.deepEqual(await checkBuild(folder,suite,first),baseline);
				}
				clean(); const comparison=canonicalJson({
					candidate: product,verifier: process.env.GITHUB_SHA,suite
					, test: sha256(input)
					, rows,...repairZend||repairComposer||repairPerl?{captures}:{},...profile==="php-recursive"?{probeHeader: phpProbeHeaderWitness}:{}
				});
				await writeFile(join(dir,"comparison.json"),comparison,{flag: "wx"});
				console.log(suite+" checked: "+sha256(comparison));
			}
		}
		catch(error)
		{
			const tail=await readFile(join(folder,"run.tap"),"utf8").catch(()=>"");
			console.error(suite,pass,error.stack,tail.slice(-6000)); failures.push(suite+"/"+pass+": "+error.message); break;
		}
		finally
		{ await rm(scratch,{recursive: true,force: true}); }
	}
}
clean(); if(failures.length) throw Error(failures.join("\n"));
