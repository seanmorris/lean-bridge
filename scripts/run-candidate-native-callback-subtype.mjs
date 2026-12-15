/** @file Run the C-family callback Subtype acceptance twice; preserve exact packages, callers and relocation traces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {subtypeProduct} from "./lib/successor-native-subtype.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeSubtypeControl,repairedNativeSubtypeInputs,repairedNativeSubtypeCalls} from "./lib/repaired-native-subtype-controls.mjs";
import {stageIndependentSubtypeHelper} from "./lib/candidate-independent-subtype.mjs";
import {nativeSubtypeInputs,nativeSubtypeTitle as title,nativeSubtypeTest as test,profiles,routes,checkNativeSubtypeHandoff} from "./lib/candidate-native-callback-subtype.mjs";

const [checkout,destination,mode,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length&&[undefined,"--successor","--repair"].includes(mode));
const repair=mode==="--repair",candidate=repair?workshopPackageProduct:mode?subtypeProduct:corpusCandidate;
const cwd=await realpath(checkout),source=await nativeSubtypeInputs(cwd,candidate),raw=await readFile(join(cwd,test)),hash=o=>sha256(canonicalJson(o));
const history=repair?await nativeSubtypeControl():null;if(repair)repairedNativeSubtypeInputs(history,source);
assert.equal(sha256(raw),source.inputs[test]);const scratch=await mkdtemp(join(tmpdir(),"lb-native-checked-"));
const save=(path,o)=>writeFile(path,canonicalJson(o),{flag: "wx"});
/**
 * Stage the original test with an independent review and observers for the selected release.
 *
 * @param dir - Fresh task-owned test directory.
 * @param out - Evidence directory for this pass.
 */
async function stage(dir,out)
{
	const helpers=join(dir,"tests/helpers"),file=join(dir,test);await mkdir(helpers,{recursive: true});
	if(!mode)await symlink(join(cwd,"src"),join(dir,"src"),"dir");
	else
	{
		await mkdir(join(dir,"src/build"),{recursive: true});for(const family of ["analyze","backends","capsule","release"])await symlink(join(cwd,"src",family),join(dir,"src",family),"dir");
		const real=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
		await writeFile(join(dir,"src/build/canonical-build.mjs"),[
			"import {buildCanonicalProject as build} from "+real("src/build/canonical-build.mjs")+";"
			, "import {sha256} from "+real("src/capsule/node.mjs")+";import {writeFile,readFile} from 'node:fs/promises';import {basename,dirname,join} from 'node:path';"
			, "export async function buildCanonicalProject(o){const r=await build({...o,cache:{policy:'off',directory:null}});"
			, ...repair?["if(r.project!==o.projectRoot||r.output!==o.outputRoot||JSON.stringify([...r.targets].sort())!==JSON.stringify(['c','cpp']))throw Error('Unexpected built roots or targets');"
				, "const receipt=JSON.parse(await readFile(join(r.output,'package-set-receipt.json')));const hashes=receipt.packages.flatMap(p=>p.artifacts.map(a=>a.sha256)).sort();"
				, "if(hashes.length!==2||JSON.stringify(hashes)!==JSON.stringify(r.packages.map(p=>p.sha256).sort()))throw Error('Built archives differ from handoff');"]:[]
			, "const route=basename(dirname(o.projectRoot)).replace(/-author$/u,'');if(!['ordinary','reviewed'].includes(route))throw Error('Unknown subtype author');"
			, "const record={policy:'off',project:sha256(o.projectRoot),output:sha256(o.outputRoot),receipt:sha256(await readFile(join(o.outputRoot,'package-set-receipt.json')))};"
			, "await writeFile(join("+JSON.stringify(out)+",'cache-'+route+'.json'),JSON.stringify(record),{flag:'wx'});return r;}"
		].join("\n"));
	}
	await writeFile(file,raw,{flag: "wx"});
	for(const name of ["lake-workspace","callback-subtype-retained-packages"])await symlink(join(cwd,"tests/helpers",name+".mjs"),join(helpers,name+".mjs"));
	await stageIndependentSubtypeHelper(cwd,join(helpers,"callback-subtype-fixture.mjs"),source.review);
	const original=JSON.stringify(pathToFileURL(join(cwd,"tests/helpers/copied-fixture-install.mjs")).href);
	const observer=JSON.stringify(new URL(mode?"./lib/successor-native-subtype.mjs":"./lib/candidate-c-family-relocation.mjs",import.meta.url).href);
	await writeFile(join(helpers,"copied-fixture-install.mjs"),[
		"export {nativeFixtureEnvironment} from "+original+";import {installCopiedConsumer as install} from "+original+";"
		, "import {"+(mode?"captureStockSubtype as captureCFamilyDeployment":"captureCFamilyDeployment")+"} from "+observer+";import {readFile,writeFile} from 'node:fs/promises';"
		, "import {join,basename} from 'node:path';import assert from 'node:assert/strict';"
		, "export async function installCopiedConsumer(options){const observed=await install(options),h=options.profile,[pkg]=options.packages;"
		, "const route=basename(options.handoff).replace(/-handoff$/u,'');assert.ok(['ordinary','reviewed'].includes(route));assert.ok(['c','cpp'].includes(h));"
		, "const root=join(options.consumer,h),installed=join(root,pkg.name+'-'+pkg.version+'-'+h),model=await readFile(join(installed,'share/lean-bridge/component/model.json'));"
		, "const trace=await captureCFamilyDeployment(options,observed,model,'callbacksubtypes');const path=join("+JSON.stringify(out)+",route+'-'+h);"
		, "await writeFile(path+'-trace.json',JSON.stringify(trace),{flag:'wx'});await writeFile(path+'-caller.'+h,await readFile(join(root,'consumer.'+h)),{flag:'wx'});return observed;}"
		, ""
	].join("\n"),{flag: "wx"});return file;
}
const envKey="LEAN_BRIDGE_CALLBACK_SUBTYPE_NATIVE_",args=["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title+"$"];
try
{
	if(destination==="--preflight")
	{
		const file=await stage(scratch,scratch),env={...process.env};delete env[envKey+"PROFILES"];assert.deepEqual(await readFile(file),raw);
		const output=execFileSync(process.execPath,[...args,file],{cwd,env,encoding: "utf8"});assert.ok(output.includes("ok 1 - "+title+" # SKIP"));assert.match(output,/# pass 0\n# fail 0\n# cancelled 0\n# skipped 1/u);
		const adapter=await import(pathToFileURL(join(scratch,"tests/helpers/callback-subtype-fixture.mjs")));assert.deepEqual(adapter.callbackSubtypeReviewedIr(source.review),source.review);
		const bad=structuredClone(source.review);bad.declarations.pop();assert.throws(()=>adapter.callbackSubtypeReviewedIr(bad));
		console.log(JSON.stringify({authors: source.authors,contract: source.contract,inputs: hash(source.inputs),callers: profiles.map(h=>sha256(source.callerBytes(source.review,h)))}));
	}else
	{
		const root=resolve(destination),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);await mkdir(root);
		const checker=await source.load("tests/helpers/callback-subtype-native-ci.mjs"),retention=await source.load("tests/helpers/callback-subtype-retained-packages.mjs"),trials=[],roots=new Set();
		for(const pass of ["first","second"])
		{
			const dir=join(scratch,pass),out=join(root,pass);await mkdir(out);const file=await stage(dir,out),tapPath=join(out,"run.tap"),output=join(out,"report.json");
			const stream=await open(tapPath,"wx");console.log("Native callback Subtype "+pass+" started");
			try
			{execFileSync(process.execPath,[...args,file],{cwd,env: {...process.env,TMPDIR: dir,[envKey+"PROFILES"]: profiles.join(","),[envKey+"OUTPUT"]: output},stdio: ["ignore",stream.fd,stream.fd]});}
			catch(error)
			{console.error((await readFile(tapPath,"utf8")).slice(-6000));throw error;}finally
			{await stream.close();}
			const tap=await readFile(tapPath),bytes=await readFile(output),report=JSON.parse(bytes);
			checkCorpusTap(tap.toString(),title);checker.callbackSubtypeNativeVerification("native",candidate,tap.toString(),report);
			assert.equal(bytes.toString(),canonicalJson(report));await retention.verifyCallbackSubtypeRetainedPackages(out,report);
			const packs={},traces={};for(const route of routes)
			{
				const observed={};for(const h of profiles)
				{
					const pre=join(out,route+"-"+h),caller=await readFile(pre+"-caller."+h);assert.equal(caller.toString(),source.callerBytes(source.review,h));
					const data=await readFile(pre+"-trace.json");observed[h]=JSON.parse(data);traces[route+"/"+h]={trace: sha256(data),source: sha256(caller)};
				}
				packs[route]=await checkNativeSubtypeHandoff(join(out,"evidence",route,"handoff"),source,route,report,observed);
				if(repair)repairedNativeSubtypeCalls(history,pass,route,packs[route],observed);
				console.log(pass+" "+route+" native subtype packages "+hash(packs[route]));
			}
			assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);if(trials.length)assert.deepEqual(packs,trials[0].packs);
			const cache={};if(mode)for(const route of routes)
			{
				const marker=JSON.parse(await readFile(join(out,"cache-"+route+".json")));
				assert.deepEqual([marker.policy,marker.receipt],["off",packs[route].receipt]);
				for(const digest of [marker.project,marker.output])
				{assert.match(digest,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(digest));roots.add(digest);}
				cache[route]=marker;
			}
			trials.push({pass,packs,traces,tap: sha256(tap),report: sha256(bytes),retained: sha256(await readFile(join(out,"retained-packages.json"))),...(mode?{cache}:{})});source.clean();
		}
		const comparison={schemaVersion: 1,candidate,verifier,authors: source.authors,inputs: source.inputs,contract: source.contract,trials};
		await save(join(root,"comparison.json"),comparison);console.log("Native callback Subtype verified "+hash(comparison));
	}
}finally
{await rm(scratch,{recursive: true});}
