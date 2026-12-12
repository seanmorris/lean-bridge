/** @file Replay every original Python or Ruby archive before crediting its installed caller. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayPackageSuites} from "./lib/candidate-package-suites.mjs";
import {checkPythonBuild,pythonFixtures} from "./lib/candidate-python-corpus.mjs";
import {pythonPositionFacts} from "./lib/candidate-python-positions.mjs";
import {checkRubyBuild,rubyFixtures} from "./lib/candidate-ruby-corpus.mjs";
import {rubyPositionFacts} from "./lib/candidate-ruby-positions.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {scriptedCorpusInputs} from "./lib/successor-scripted-corpus-inputs.mjs";
import {compareScriptedDeliveries,repairedScriptedLane,scriptedCorpusClaims,scriptedCorpusLane,scriptedCorpusTools} from "./lib/successor-scripted-corpus.mjs";
import {replayPythonInstall} from "./lib/repaired-python-corpus.mjs";
import {replayRubyInstall} from "./lib/repaired-ruby-corpus.mjs";

const args=process.argv.slice(2),repair=args.at(-2)==="--repair",checkout=repair?await realpath(args.splice(-2)[1]):null;
const [profile,runId,jobId,output,saved,...rest]=args;assert.ok(output&&!rest.length);
const lane=(repair?repairedScriptedLane:scriptedCorpusLane)(profile,Number(runId),Number(jobId)),product=lane.artifactProduct,py=profile==="python";
const clean=()=>{if(repair)
{const git=(...a)=>execFileSync("git",a,{cwd: checkout,encoding: "utf8"});assert.equal(git("rev-parse","HEAD").trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");}};clean();
const cwd=fileURLToPath(new URL("../",import.meta.url)),file=p=>execFileSync("git",["show",product+":"+p],{cwd,encoding: "utf8"});
const {inputs,sources,values}=scriptedCorpusInputs(profile,file),{a,log,events}=singleSuccessorUpload(lane);
assert.ok(events.some(e=>e.startsWith("Lean (version 4.32.2")&&e.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
assert.ok(events.includes("glibc 2.39"));const tools=scriptedCorpusTools(profile,events),relocations={};
for(const [f,i] of Object.entries(inputs))
{
	assert.ok(events.includes(profile+"/"+f+" original test imported: "+i.test));
	for(const pass of ["first","second"])assert.equal(events.filter(e=>e===f+" "+pass+" started").length,1);
}
const replay=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const named={},namedDigests={},installs={};
	if(repair)for(const f of Object.keys(py?pythonFixtures:rubyFixtures))
	{
		const buf=await readFile(join(root,f,"first/by-name.json"));named[f]=JSON.parse(buf);assert.equal(buf.toString(),canonicalJson(named[f]));
		namedDigests[f]=sha256(buf);assert.equal(events.filter(e=>e===f+" named "+(py?"pip":"RubyGems")+" releases "+namedDigests[f]).length,1);
	}
	const positionFacts=(f,ir,caller)=>(py?pythonPositionFacts:rubyPositionFacts)(f,ir,caller,values);
	const inspect=async(f,row,dir)=>{
		if(repair&&dir===join(root,f,"first",row.path))(installs[f]??={})[row.path]=(py?replayPythonInstall:replayRubyInstall)(checkout,f,dir,row);
		if(!py||f==="structured-callables")return;
		const raw=await readFile(join(dir,"two-floor-callers.json")),record=JSON.parse(raw);
		assert.deepEqual([record.archive,record.caller],[row.archive.sha256,row.facts.caller]);
		const key=[f,...dir.split("/").slice(-2)].join("/");assert.ok(!Object.hasOwn(relocations,key));relocations[key]=sha256(raw);
	};
	const batch=await replayPackageSuites({root,fixtures: py?pythonFixtures:rubyFixtures,profile,file,sources,checkBuild: py?checkPythonBuild:checkRubyBuild,positionFacts,inspect});
	const raw=await readFile(join(root,"comparison.json"),"utf8");
	assert.equal(raw,canonicalJson({candidate: product,verifier: lane.verifier,results: batch.results,failures: []}));
	return {...batch,comparison: sha256(raw),...repair?{named,namedDigests,installs}:{}};
});
clean();
const hosted={run: lane.run,job: lane.job,attempt: 1,id: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const ecosystem=py?"pypi":"rubygems",r={scope: repair?"repaired-installed-"+ecosystem+"-corpus":"successor-installed-scripted-corpus",profile,product,verifier: lane.verifier,hosted,tools,inputs,relocations,...replay};
r.positions=scriptedCorpusClaims(profile,lane,r);
if(repair)r.earlierDeliveries=compareScriptedDeliveries(profile,await readFile(new URL("../docs/evidence/successor-c601940/"+ecosystem+"-corpus-hosted.json",import.meta.url)),r);
await writeFile(resolve(output),canonicalJson(r),{flag: "wx"});console.log(r.positions.length,"installed "+profile+" positions");
