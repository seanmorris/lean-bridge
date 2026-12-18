/** @file Authenticate both original CLR builds and each closed NuGet archive before accepting any field. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {hostRecordInputs} from "./lib/candidate-host-record-inputs.mjs";
import {checkClrFieldArchive} from "./lib/candidate-clr-field-archive.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkManagedHostFieldBuilds} from "./lib/repaired-managed-host-field-build.mjs";
import {reinstallClrHostFields} from "./lib/repaired-clr-host-field-install.mjs";

const [out,...rest]=process.argv.slice(2);assert.ok(out,"Expected a new compact receipt path");
const repair=rest.length>0;assert.deepEqual(rest,repair?["--repair"]:[]);
const candidate=repair?workshopPackageProduct:corpusCandidate;
const [run,job,verifier,tag]=repair?[49194271131,151336439222,"1576ced722ae9a6d257f8dae20c9c93c2295fb39","repaired-clr-host-fields"]
	:[48265693332,148170407564,"24374ef12adbd49f61b98cf22e2fffa92218e7ba","clr-host-fields"];
const hash=v=>sha256(canonicalJson(v)),get=p=>execFileSync("git",["show",candidate+":"+p],{cwd: new URL("../",import.meta.url)});
const inputs=hostRecordInputs("dotnet",get),controls={};for(const p of ["tests/helpers/lake-workspace.mjs","tests/helpers/offline-author-cli.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","tests/fixtures/dotnet-host-record/Program.cs","tests/fixtures/dotnet-host-record/WrongMeter.cs","tests/fixtures/dotnet-host-record/Workshop.lean","src/release/package-set-receipt.mjs"])controls[p]=sha256(get(p));
const {uploads,pins,events,log}=callbackUploads({
	run
	, job
	, verifier
	, tag
	, artifactStem: "clr-host-fields"
	, artifactProduct: candidate
	, workflow: "candidate-clr-host-fields.yml"
	, title: "Installed CLR host-object field identity"
	, setup: ["Check out the verifier","Check out the immutable candidate","Verify the isolated SDK before building either package","Install the pinned Lean and .NET toolchains","Check the frozen CLR field and review controls"]
	, execution: "Run both clean builds and the relocated CLR callers"},k=>k==="control"?"Retain comparison and original CLR reports":"Retain "+k.replace("-"," ")+" NuGet package");
const readJson=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const routes=["ordinary","reviewed"],{comparison,control}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const c=await readJson(join(root,"comparison.json")),expected=["comparison.json"],order=[];
	assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,inputs,controls,tools: c.tools,trials: c.trials});
	assert.equal(c.tools.sdk,"8.0.424");assert.match(c.tools.binary,/^[0-9a-f]{64}$/u);
	assert.deepEqual(Object.keys(c.tools.versions).sort(),["host/fxr","shared/Microsoft.NETCore.App"]);
	for(const version of Object.values(c.tools.versions))assert.match(version,/^8\.0\.\d+$/u);
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);
	assert.notEqual(c.trials[0].packs.ordinary.receipt,c.trials[0].packs.reviewed.receipt);
	if(repair)checkManagedHostFieldBuilds(c.trials);
	for(const t of c.trials)
{
		const prefix=t.pass+"/",tap=await readFile(join(root,prefix+"run.tap"));expected.push(prefix+"run.tap");
		assert.equal(sha256(tap),t.tap);checkCorpusTap(tap.toString(),"installed NuGet records separate copied CLR arrays from application-owned fields");
		order.push("CLR host fields "+t.pass+" started");
		assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.observations).sort(),routes);
		for(const route of routes)
{
			const f=prefix+route+".execution.json",g=prefix+route+".package-set.json";expected.push(f,g);
			const e=await readJson(join(root,f)),receipt=await readJson(join(root,g)),obs=t.observations[route],pack=t.packs[route];
			const old=JSON.parse(get("docs/evidence/dotnet-host-record-20261126/"+route+".execution.json"));
			assert.deepEqual(e,{...old,packageSetSha256: hash(receipt)});
			assert.deepEqual([hash(e),e.consumerSha256,e.reviewedSourceSha256,e.packageSetSha256,e.observed],[obs.report,inputs.clients.dotnet.sha256,route==="ordinary"?null:inputs.reviewedInput,pack.receipt,pack.observed]);
			assert.match(obs.client,/^[0-9a-f]{64}$/u);assert.deepEqual([pack.closedFeed,pack.sdkFree,pack.secondMove],[true,true,true]);
			order.push(t.pass+" "+route+" installed CLR host fields "+hash(pack));
}
}
	const comparison=hash(c);order.push("CLR host fields verified "+comparison);
	assert.deepEqual(events.filter(l=>/^CLR host fields (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) installed CLR host fields /u.test(l)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {comparison,control: c};
});
const stock={};
for(const t of control.trials)for(const route of routes)
{
	const key=t.pass+"-"+route;
	await withBoundedCandidateArchive(uploads[key],null,165,async root=>{
		const i=await readJson(join(root,"installed.json")),a=await checkClrFieldArchive(join(root,"handoff"),route,inputs,i);
		const {client,...facts}=i;assert.equal(client,t.observations[route].client);assert.deepEqual({...facts,archiveContents: a},t.packs[route]);
		assert.deepEqual(await nativeArtifactPaths(root),[...repair?["compiler.json"]:[],"handoff/archives/Workshop.Host.1.0.0.nupkg","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256","installed.json"]);
		if(repair)
{
			assert.deepEqual(await readJson(join(root,"compiler.json")),t.captures[route]);
			if(t.pass==="first")
{
				const caller=get(inputs.clients.dotnet.path);
				assert.equal(sha256(caller),inputs.clients.dotnet.sha256);
				stock[route]=await reinstallClrHostFields({row: t.packs[route],file: join(root,"handoff/archives/Workshop.Host.1.0.0.nupkg"),caller,wrong: get("tests/fixtures/dotnet-host-record/WrongMeter.cs")});
				console.log("Installed "+route+" host-object fields in a clean stock project; replayed after relocation");
}
}
		console.log("Replayed "+key+" CLR field package "+i.receipt);
	});
}
const compact=canonicalJson({...control,scope: "installed-clr-host-object-fields",comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log),...repair?{stock}:{}});
await writeFile(out,compact,{flag: "wx"});console.log("Verified CLR field receipt "+sha256(compact));
