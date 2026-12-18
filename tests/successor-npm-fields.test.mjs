/** @file Field controls check that the Lean author and JS caller are product inputs; strict TS belongs to the verifier. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,fieldPackages,successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {checkFieldBuilds,frozenFieldVerifier,npmFieldInputs} from "../scripts/lib/successor-npm-fields.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {npmExchangeArtifact} from "../scripts/lib/successor-npm-exchange-origin.mjs";
import {npmFieldLane} from "../scripts/lib/successor-npm-field-origin.mjs";
import {checkFieldResolution,namedFieldPositions} from "../scripts/lib/successor-npm-field-positions.mjs";

const blob=p=>readFileSync(new URL("../"+p,import.meta.url));
test("field resolution requires the observed package, transitive runtime and exact React framework",()=>{
	const pkg="compounds",rt="@lean-bridge/runtime",id="a".repeat(64),rtVersion="0.0.0-abi2."+id;
	const item=(c,version,dependencies={})=>({files: id,archive: c.repeat(64),version,dependencies,integrity: "sha512-"+Buffer.alloc(64,c).toString("base64")});
	const packages={[pkg]: item("b","1.0.0",{[rt]: rtVersion}),[rt]: item("c",rtVersion)};
	const facts={component: packages[pkg].archive,runtime: packages[rt].archive,runtimeIdentity: id};
	const plain={direct: {[pkg]: "1.0.0"},packages};checkFieldResolution(pkg,plain,facts,[]);
	const extra={react: item("d","19.2.8"),"react-dom": item("e","19.2.8",{scheduler: "^0.27.0"}),scheduler: item("f","0.27.0")};
	const fw=Object.entries(extra).map(([name,o])=>({name,version: o.version,sha256: o.archive,archive: "framework/"+name+"-"+o.version+".tgz"}));
	const react={direct: {...plain.direct,react: "19.2.8","react-dom": "19.2.8"},packages: {...packages,...extra}};
	checkFieldResolution(pkg,react,facts,fw);
	for(const alter of [r=>{r.direct[rt]=rtVersion;},r=>{r.direct.scheduler="0.27.0";},r=>{delete r.packages[pkg].dependencies[rt];},r=>{r.packages[rt].archive=id;},r=>{delete r.packages["react-dom"].dependencies.scheduler;}])
	{const bad=structuredClone(react);alter(bad);assert.throws(()=>checkFieldResolution(pkg,bad,facts,fw));}
	assert.throws(()=>checkFieldResolution(pkg,react,facts,fw.toReversed()));
	assert.throws(()=>namedFieldPositions({suite: pkg,product: corpusCandidate,hosted: {},checked: {}}));
});
test("each public field suite binds its own caller sources without expecting verifier fixtures in the product",async()=>{
	const rows=new Set();
	for(const pkg of Object.keys(fieldPackages))
	{
		const paths=[],inputs=await npmFieldInputs(pkg,p=>{paths.push(p);return blob(p);});
		assert.equal(paths.length,2);assert.match(paths[0],/^tests\/fixtures\/.+-consumers\/npm\.mjs$/u);
		assert.ok(paths[1].startsWith("tests/fixtures/onboarding/npm-"+pkg+"/"));
		assert.equal(inputs.sources.caller,sha256(inputs.original));assert.equal(inputs.sources.author,sha256(blob(paths[1])));
		assert.equal(inputs.sources.typed,sha256(blob("tests/fixtures/candidate-npm-consumers/"+pkg+".ts")));
		rows.add(inputs.sources.typed);
	}
	assert.equal(rows.size,5);
	await assert.rejects(npmFieldInputs("records",blob));
	await assert.rejects(npmFieldInputs("lists",p=>p.endsWith(".mjs")?blob("tests/fixtures/alias-consumers/npm.mjs"):blob(p)),/Missing installed lists field comparison/u);
});
test("successor field jobs reject sibling suites, historical comparisons, mixed builds and partial failures",()=>{
	const options={pkg: "compounds",verifier: "a".repeat(40),builds: [{path: "ordinary-source"},{path: "reviewed-ir"}]};
	const c={candidate: successorNpmProduct,verifier: options.verifier,results: {compounds: options.builds},failures: []};
	checkFieldBuilds(c,options);
	const repaired={...c,candidate: workshopPackageProduct};
	checkFieldBuilds(repaired,{...options,repair: true});
	assert.throws(()=>checkFieldBuilds(repaired,options));assert.throws(()=>checkFieldBuilds(c,{...options,repair: true}));
	assert.throws(()=>checkFieldBuilds(repaired,{...options,repair: true,frozen: true}));
	for(const bad of [{...c,results: {...c.results,lists: []}},{...c,results: {compounds: options.builds.slice(1)}},{...c,failures: ["compounds/second"]},{...c,verifier: frozenFieldVerifier},{...c,candidate: corpusCandidate}])
		assert.throws(()=>checkFieldBuilds(bad,options));
	const old={candidate: corpusCandidate,verifier: frozenFieldVerifier,failures: [],results: Object.fromEntries(Object.keys(fieldPackages).map(k=>[k,k==="compounds"?options.builds:[]]))};
	checkFieldBuilds(old,{...options,frozen: true,verifier: frozenFieldVerifier});
	assert.throws(()=>checkFieldBuilds(old,{...options,verifier: frozenFieldVerifier}));
});
test("an independent field upload survives an unrelated suite failure, but cannot stand in for another field",()=>{
	const repaired=npmFieldLane("compounds",48967258329,150609761689,true);assert.equal(repaired.artifactProduct,workshopPackageProduct);
	assert.throws(()=>npmFieldLane("compounds",48947402605,150546354585,true));assert.throws(()=>npmFieldLane("unknown",repaired.run,repaired.job,true));
	const lanes=Object.keys(fieldPackages).map(pkg=>npmFieldLane(pkg,71,72)),selected=lanes.find(l=>l.only==="npm-compounds");
	const repo={id: 9,full_name: "seanmorris/lean-bridge"},ref="ci/vo1224-"+selected.tag+"/"+selected.verifier;
	const run={id: 71,run_attempt: 1,head_sha: selected.verifier,event: "create",head_branch: ref,path: ".github/workflows/"+selected.workflow,repository: repo,head_repository: repo,status: "completed",conclusion: "failure"};
	const job={id: 72,run_id: 71,run_attempt: 1,head_sha: selected.verifier,name: selected.title,runner_group_name: "GitHub Actions",labels: ["ubuntu-24.04"],started_at: "2026-12-11T10:00:00Z",completed_at: "2026-12-11T11:00:00Z",status: "completed",conclusion: "failure",steps: []};
	const step=(name,conclusion)=>job.steps.push({name,number: job.steps.length+1,conclusion});
	for(const name of selected.setup)step(name,"success");
	for(const l of lanes)
{step(l.execution,l===selected?"success":"failure");step(l.uploadStep,l===selected?"success":"skipped");}
	const a={id: 75,name: installedArtifactName(selected,selected.only),digest: "sha256:"+"a".repeat(64),size_in_bytes: 256,expired: false,created_at: "2026-12-11T10:20:00Z",workflow_run: {id: 71,head_sha: selected.verifier,head_branch: ref,repository_id: 9,head_repository_id: 9}};
	const page={total_count: 1,artifacts: [a]};assert.equal(npmExchangeArtifact(selected,run,job,page,lanes).id,75);
	assert.throws(()=>npmExchangeArtifact(lanes[0],run,job,page,lanes));
	assert.throws(()=>npmExchangeArtifact(selected,{...run,path: ".github/workflows/candidate-npm-corpus.yml"},job,page,lanes));
	assert.throws(()=>npmExchangeArtifact(selected,run,job,{total_count: 2,artifacts: [a,a]},lanes));
	assert.throws(()=>npmExchangeArtifact(selected,run,job,page)); // Old Ticket workflow has different siblings.
});
