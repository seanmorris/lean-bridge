/** @file Build all plain C, GMP C and C++ variant fixtures twice using the pinned product and stock test harness. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,readdir,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {variantPacketFields} from "./lib/candidate-variant-packet-fields.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkVariantCapture,originalVariantBuilds} from "./lib/repaired-variant-builds.mjs";
import {variantDeployment} from "./lib/successor-variant-sdk.mjs";

const [checkout,harness,destination,...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.ok(destination);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae",kit=repair?product:"f5bd9d3ae53cb5e0e4db17f1db0ae14a5950a63e";
const baseline=repair?await originalVariantBuilds():null,captures=[],seen=new Set();
const p=await realpath(checkout),h=await realpath(harness),git=(dir,...args)=>execFileSync("git",args,{cwd: dir});
for(const [dir,rev] of [[p,product],[h,kit]])assert.equal(git(dir,"rev-parse","HEAD").toString().trim(),rev);
for(const dir of [p,h])assert.equal(git(dir,"status","--porcelain","--untracked-files=no").length,0);
for(const tree of ["src","schema","tests/fixtures"])assert.deepEqual(git(p,"rev-parse","HEAD:"+tree),git(h,"rev-parse","HEAD:"+tree));
const helper=name=>"tests/helpers/"+name+".mjs",prefix="tests/fixtures/variant-consumers/";
const overlay=["tests/c-variants.test.mjs","tests/cpp-variants.test.mjs",...["stock-native-callers","owned-native-relocation","variant-sdk-relocation","pkg-config-arguments","copied-fixture-install"].map(helper)];
const titles={c: "installed C and C/GMP variants preserve named constructors and copied payloads",cpp: "installed C++ variants preserve every named constructor and copied payload"};
const hashes=Object.fromEntries(overlay.map(path=>[path,sha256(git(h,"show",kit+":"+path))]));
if(repair)
{
	assert.deepEqual(hashes,{...baseline.hashes,[helper("owned-native-relocation")]: "1c9685fdcccd620c49c813b52b15876a506d3ed4b0853f638eb18edb481f029b",[helper("stock-native-callers")]: "00bc215774c1d565987ef8ba136d88b7c7f791f44e8c2373e4b63bd2d4fad7d3"});
	for(const [tree,oid] of Object.entries({src: "66444f7b1a66bcb593dc2e86498a838187ef2b41",schema: "cfc23725515236993e028ee0277725177422e903","tests/fixtures": "6096402044ebd915f0f932fe5016f9af9b19d110"}))assert.equal(git(p,"rev-parse","HEAD:"+tree).toString().trim(),oid);
}
const reference=async host=>{
	const raw=await readFile(new URL("../docs/evidence/"+host+"-variants-20260921.json",import.meta.url));
	assert.equal(sha256(raw),host==="c"?"b989789ced365c9ad114e44e104665377f96b2507cfbcf442b9b2c0e3f2ca3c8":"9ccdbc259f0d2ea06b7c1e9dbae40a3fc349a08bf49bd454a2f502cab371c0ff");
	return JSON.parse(raw).executions;
};
const output=resolve(destination),preflight=destination==="--preflight",roots=[],summaries={},verifier=process.env.GITHUB_SHA;
if(!preflight)
{assert.match(verifier,/^[a-f0-9]{40}$/u);await mkdir(output);}
for(const pass of preflight?["preflight"]:["first","second"])
{
	if(!preflight)await mkdir(join(output,pass));summaries[pass]=[];
	for(const host of ["c","cpp"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-variant-sdk-")),folder=join(output,pass,host),temp=join(scratch,"tmp");
		const test="tests/"+host+"-variants.test.mjs",prior=await reference(host);roots.push(sha256(scratch));
		try
		{
			await mkdir(join(scratch,"tests/helpers"),{recursive: true});await mkdir(temp);
			for(const name of [...repair?[]:["src"],"scripts","schema","package.json","tests/fixtures"])await symlink(join(p,name),join(scratch,name));
			if(repair)
			{
				// Keep the original test unchanged. Only its compiler import is wrapped to record the real invocation.
				await mkdir(join(scratch,"src/build"),{recursive: true});
				for(const [dir,except] of [["src","build"],["src/build","canonical-build.mjs"]])
				{
					for(const name of await readdir(join(p,dir)))if(name!==except)await symlink(join(p,dir,name),join(scratch,dir,name));
				}
				const orig=JSON.stringify(pathToFileURL(join(p,"src/build/canonical-build.mjs")).href),observer=JSON.stringify(new URL("./lib/repaired-variant-builds.mjs",import.meta.url).href);
				await writeFile(join(scratch,"src/build/canonical-build.mjs"),"export * from "+orig+";import {buildCanonicalProject as build} from "+orig+";import {observeVariantBuild} from "+observer+";export const buildCanonicalProject=options=>observeVariantBuild(build,options,"+[host,folder,pass].map(v=>JSON.stringify(v)).join(",")+");",{flag: "wx"});
			}
			for(const name of await readdir(join(p,"tests/helpers")))
			{
				if(!overlay.includes("tests/helpers/"+name)&&name!=="package-set.mjs")await symlink(join(p,"tests/helpers",name),join(scratch,"tests/helpers",name));
			}
			for(const path of overlay)await writeFile(join(scratch,path),git(h,"show",kit+":"+path),{flag: "wx"});
			const file=JSON.stringify(pathToFileURL(join(p,helper("package-set"))).href),observer=JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href);
			await writeFile(join(scratch,helper("package-set")),[
				"import {copyPackageSetHandoff as copy,retainPackageSetEvidence as retain} from "+file+";"
				, "import {observeJvmHandoff} from "+observer+";"
				, 'import {readFile,mkdir} from "node:fs/promises";import {join} from "node:path";'
				, "export async function copyPackageSetHandoff(source,hand){const r=await copy(source,hand);"
				, 'const {exports}=JSON.parse(await readFile(join(source,"native/component/model.json")));'
				, 'const group=r.packages[0].target==="cpp"?"cpp":exports.some(d=>d.name==="Variants.echo_scalars")?"gmp":"plain";'
				, "const dir=join("+JSON.stringify(folder)+",group);await mkdir(dir,{recursive:true});"
				, "await observeJvmHandoff(source,hand,dir,retain);return r;}"
			].join("\n"),{flag: "wx"});
			const env={...process.env,TMPDIR: temp,["LEAN_BRIDGE_"+host.toUpperCase()+"_VARIANT_TEST"]: preflight?"0":"1"};
			const args=["--test","--test-concurrency=1","--test-reporter=tap",test];
			if(preflight)
			{
				const tap=execFileSync(process.execPath,args,{cwd: scratch,env,encoding: "utf8"});
				assert.ok(tap.includes("ok 1 - "+titles[host]+" # SKIP"));assert.ok(tap.includes("# skipped 1"));
				console.log("Verified variant caller selection "+host);continue;
			}
			await mkdir(folder);console.log("Variant "+pass+" "+host+" started "+roots.at(-1));
			const tap=join(folder,"run.tap"),stream=await open(tap,"wx");
			try
			{execFileSync(process.execPath,args,{cwd: scratch,env,stdio: ["ignore",stream.fd,stream.fd]});}
			catch(error)
			{console.error((await readFile(tap,"utf8")).slice(-8000));throw error;}
			finally
			{await stream.close();}
			checkCorpusTap(await readFile(tap,"utf8"),titles[host]);
			await rename(join(scratch,"build/variants",host+".json"),join(folder,"report.json"));
			const report=JSON.parse(await readFile(join(folder,"report.json")));assert.equal(report.schemaVersion,1);
			assert.deepEqual(report.reports.map(r=>[r.transport,r.path]),prior.map(r=>[r.transport,r.path]));
			for(const [i,r] of report.reports.entries())
			{
				const group=r.transport??"cpp",dir=join(folder,group,r.path),old=prior[i];
				const caller=group==="cpp"?"cpp.cpp":group==="gmp"?"c.c":"c-basic.c";
				assert.equal(r.consumerSha256,sha256(git(p,"show",product+":"+prefix+caller)));assert.equal(r.consumerSha256,old.consumerSha256);
				const {loadedLibraries,...counts}=r.runs[0],{loadedLibraries: previous,...expected}=old.runs[0];
				assert.deepEqual(counts,expected);assert.deepEqual(r.runs,[r.runs[0],r.runs[0]]);assert.equal(loadedLibraries.length,previous.length);
				const raw=await readFile(join(dir,"model.json")),m=JSON.parse(raw);assert.equal(sha256(raw),r.modelSha256);
				const sites=variantPacketFields(m.bindingIr);assert.deepEqual(sites.map(s=>s.shape),["variant","list"]);
				assert.deepEqual(r.deployment.stages.moved,r.deployment.stages.reoccupied);
				const receipt=await readFile(join(dir,"handoff/package-set-receipt.json"));
				assert.equal(sha256(receipt),r.receiptSha256);assert.deepEqual(JSON.parse(receipt).packages,r.packages);
				summaries[pass].push({host,group,path: r.path,caller: r.consumerSha256,sites,counts,receipt: r.receiptSha256,archive: r.packages[0].artifacts[0],model: r.modelSha256,binding: r.bindingIrSha256,tree: r.sourceTreeSha256});
				if(repair)
				{
					const row=summaries[pass].at(-1),prior=baseline.rows.find(v=>v.group===group&&v.path===r.path);
					assert.deepEqual(row,prior);assert.deepEqual(variantDeployment(r,old,r.installedFiles),row.counts);
					const c=JSON.parse(await readFile(join(folder,group+"-"+r.path+"-build.json")));checkVariantCapture(pass,row,c,seen);captures.push(c);
				}
			}
			console.log("Variant "+pass+" "+host+" verified "+sha256(canonicalJson(report)));
		}
		finally
		{await rm(scratch,{recursive: true,force: true});}
	}
}
if(!preflight)
{
	assert.equal(new Set(roots).size,4);assert.deepEqual(summaries.first,summaries.second);
	assert.equal(new Set(summaries.first.map(s=>s.archive.sha256)).size,6);
	if(repair)
	{assert.equal(captures.length,12);assert.equal(seen.size,24);}
	const result={product,harness: kit,verifier,hashes,roots,rows: summaries.first,...repair?{captures}:{}},bytes=canonicalJson(result);
	await writeFile(join(output,"comparison.json"),bytes,{flag: "wx"});console.log("Variant SDK paired "+sha256(bytes));
}
