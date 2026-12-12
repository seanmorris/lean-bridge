/** @file Validate first-attempt Maven artifacts, complete compiler reports and two clean installed callers per route. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {stripVTControlCharacters} from "node:util";
import {canonicalizeJsonValue} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkJvmCorpusBuild,jvmFixtures} from "./lib/candidate-jvm-corpus.mjs";
import {structuredExampleSource} from "./lib/candidate-jvm-doc-example.mjs";
import {jvmPositionFacts} from "./lib/candidate-jvm-positions.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {replayJvmArchive} from "./lib/successor-jvm-archive.mjs";
import {compareJvmCorpusDeliveries,jvmCorpusLane,jvmCorpusClaims,repairedJvmCorpusLane} from "./lib/successor-jvm-corpus.mjs";
import {loggedSharedArchives,checkJvmHostedResolution,withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";

const [checkout,out,mode,...extra]=process.argv.slice(2),frozen=mode==="--frozen-control",repair=mode==="--repair";assert.ok(out&&(!mode||frozen||repair)&&!extra.length);
const lane=frozen?{...jvmCorpusLane,artifactProduct: "226b7fe8db2bfef130b0587bcfabd9b218e1f759",verifier: "f757f9e619dcbdcc727a244b4621e7b21aa1f0e8",run: 48004411333,job: 147267059247,tag: "jvm-structured",only: "jvm-structured",title: "Installed Java and Kotlin structured callbacks with named documentation examples"}:repair?repairedJvmCorpusLane:jvmCorpusLane;
const product=lane.artifactProduct,verifier=lane.verifier,cwd=await realpath(checkout);
const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 8<<20});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,events,log}=singleSuccessorUpload(lane),lines=events.map(stripVTControlCharacters),versions={};
for(const [k,pat] of [["lean",/^Lean \(version 4\.32\.2, .*commit f3b06c705e6c85f5314019d5d3baab0fec5b580c[,)]/u],["glibc",/^ldd \(Ubuntu GLIBC [^)]+\) 2\.\d+$/u]])
{
	const unique=[...new Set(lines.filter(l=>pat.test(l)))];assert.equal(unique.length,1,k);versions[k]=unique[0];
}
assert.ok(Number(versions.glibc.match(/2\.(\d+)$/u)[1])>=38);
const callers={callables: ["callable","jvmCallableConsumer"],"structured-callables": ["structured-callable","jvmStructuredCallableConsumer"],compounds: ["compound","jvmCompoundConsumer"]};
const fixtures=frozen?["structured-callables"]:Object.keys(jvmFixtures),passes={},results={},installs={},sharedArchives=repair?loggedSharedArchives(lines):undefined;
const replay=install=>replayJvmArchive(a,null,fixtures,async (fixture,pass,dir)=>{
	const rows=await checkJvmCorpusBuild(dir,fixture),raw=await readFile(join(dir,"report.json")),reports=JSON.parse(raw).reports;
	const [helper,fn]=callers[fixture],m=await import(pathToFileURL(join(cwd,"tests/helpers/jvm-"+helper+"-fixture.mjs")));
	const test=sha256(git("show",product+":tests/jvm-"+fixture+".test.mjs"));assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),test+"\n");
	const facts={},packages={};
	for(const row of rows)
	{
		const route=row.path,root=join(dir,route),art=row.artifacts.find(p=>p.path.endsWith(".jar")),pom=row.artifacts.find(p=>p.path.endsWith(".pom"));
		const member=n=>execFileSync("/usr/bin/unzip",["-p",join(root,"handoff",art.path),n],{maxBuffer: 12<<20});
		const prefix="META-INF/lean-bridge/component/",model=JSON.parse(await readFile(join(root,"model.json")));
		assert.deepEqual(model,JSON.parse(member(prefix+"model.json")));assert.deepEqual(model.bindingIr,JSON.parse(member(prefix+"binding-ir.json")));
		assert.equal(sha256(canonicalJson(model)),row.model);assert.equal(sha256(canonicalizeJsonValue(model.bindingIr)),row.bindingIr);
		assert.deepEqual(member("META-INF/maven/org.leanbridge/"+jvmFixtures[fixture][1]+"/pom.xml"),await readFile(join(root,"handoff",pom.path)));
		packages[route]={jar: art.sha256,pom: pom.sha256,model: row.model,binding: row.bindingIr,runtime: row.runtime,receipt: row.receipt};
		facts[route]={};
		for(const c of row.callers)
		{
			const [run]=reports.filter(s=>s.path===route&&s.profile===c.profile);
			if(repair)
{
				checkJvmHostedResolution(fixture,run.jvm,run.packages[0],art,pom);
				if(pass==="first"&&c.profile==="java")(installs[fixture]??={})[route]=await install(fixture,join(root,"handoff"),run.jvm);
}
			let source=m[fn](c.profile);if(c.profile==="kotlin"&&fixture!=="structured-callables")source=source.replace("fun main() {","fun main() {\n    checkKotlinMetadata()");
			assert.equal(sha256(source),c.source);
			facts[route][c.profile]=jvmPositionFacts(fixture,model.bindingIr,source,c.profile);
			if(fixture==="structured-callables")
			{
				const text=structuredExampleSource(git("show",product+":docs/consume/"+c.profile+".md").toString(),c.profile);
				assert.deepEqual(run.jvm.documentation,[{id: "structured-callback-example",sourceSha256: sha256(text),stdout: "copied\nfalse\n2\n",archiveSha256: art.sha256,sourceFreeExecution: true,runtimeOnlyExecution: true,normalExitCleanup: true}]);
			}
			for(const [name,v] of Object.entries({java: run.jvm.javaVersion,kotlin: run.jvm.kotlin?.version,maven: run.jvm.mavenVersion}))
			{
				if(!v)continue;const line=stripVTControlCharacters(v).split("\n")[0];assert.ok(lines.includes(line),line);
				if(versions[name])assert.equal(versions[name],line);versions[name]=line;
			}
		}
	}
	(passes[fixture]??={})[pass]={test,report: sha256(raw),tap: sha256(await readFile(join(dir,"run.tap"))),facts,packages};
	if(pass==="first")results[fixture]=rows;else assert.deepEqual(results[fixture],rows);
},sharedArchives);
const comparison=repair?await withRepairedMavenInstaller(replay):await replay();
assert.equal(comparison.toString(),canonicalJson({candidate: product,verifier,results,failures: []}));clean();
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const r={scope: frozen?"frozen-jvm-control-no-successor-credit":repair?"repaired-jvm-installed-corpus":"successor-jvm-installed-corpus",product,verifier,hosted,comparison: sha256(comparison),versions,results,passes,...repair?{installs,sharedArchives}:{}};
const positions=jvmCorpusClaims(r,lane),receipt={...r,positions};
if(repair)
{
	const path="docs/evidence/successor-c601940/jvm-corpus-hosted.json";
	const previous=await readFile(new URL("../"+path,import.meta.url)).catch(err=>{
		if(err.code!=="ENOENT")throw err;
		return execFileSync("git",["show","HEAD:"+path],{cwd: new URL("../",import.meta.url),maxBuffer: 1<<20});
	});
	receipt.earlierDeliveries=compareJvmCorpusDeliveries(previous,receipt);
}
await writeFile(resolve(out),canonicalJson(receipt),{flag: "wx"});
console.log(frozen?"Frozen control only:":repair?"Verified repaired release:":"Verified successor:",positions.length,"unique installed Java/Kotlin positions");
