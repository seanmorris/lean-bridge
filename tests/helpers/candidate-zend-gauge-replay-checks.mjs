/** @file Reject wrong record semantics and receipts from the wrong PHP-Wasm build. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {gaugeFieldContract} from "../../scripts/lib/candidate-zend-gauge-archive.mjs";
import {gaugeLane,gaugeUpload} from "../../scripts/lib/candidate-zend-gauge-origin.mjs";
import {addZendGaugeCells,zendGaugeKeys} from "../../scripts/lib/candidate-zend-gauge-cells.mjs";

const evidence=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("only the two installed Gauge fields receive credit from the original hosted upload",()=>{
	const ledger=JSON.parse(evidence("ledger")),r=JSON.parse(evidence("zend-gauge")),accepted=new Map();
	const keys=["php-wasm/host-object/ordinary-source/field","php-wasm/host-object/reviewed-ir/field"];
	assert.equal(addZendGaugeCells(accepted,{},()=>assert.fail("no receipt proposed")),0);
	assert.equal(addZendGaugeCells(accepted,ledger,evidence),2);assert.deepEqual([...accepted.keys()],keys);
	const prior=new Map([[keys[1],"prior"]]);assert.throws(()=>addZendGaugeCells(prior,ledger,evidence));assert.deepEqual([...prior],[[keys[1],"prior"]]);
	for(const mutate of [
		v=>{v.scope="local-standalone-zend-gauge-fields";}
		, v=>{v.origin.upload++;}
		, v=>{v.independent.rows.reviewed.review=null;}
		, v=>{v.independent.rows.ordinary.site.fields.pop();}
		, v=>{v.independent.applications.reviewed.runs.pop();}
		, v=>{v.independent.applications.ordinary.install.npm.direct["@lean-bridge/runtime"]="1";}
		, v=>{delete v.independent.applications.ordinary.install.composer.packages["brick/math"];}
		, v=>{v.independent.applications.reviewed.report=v.independent.applications.ordinary.report;}
	]){
		const altered=structuredClone(r);mutate(altered);assert.throws(()=>zendGaugeKeys(altered));
	}
	const stale=structuredClone(ledger);stale.zendGaugeFields.voComment++;assert.throws(()=>addZendGaugeCells(new Map(),stale,evidence));
});

const read=()=>JSON.parse(readFileSync(new URL("../fixtures/candidate-zend-gauge/workshop.binding-ir.json",import.meta.url)));
test("standalone Gauge fields carry two immutable references to the original PHP class",()=>{
	assert.deepEqual(gaugeFieldContract(read()),{record: "lean:Gauge.Pair",host: "host:meter.Box",fields: ["lead","spare"],flip: "lean:Gauge.flip"});
	for(const mutate of [
		ir=>{ir.types.find(t=>t.id==="lean:Gauge.Pair").fields[3].type={kind: "primitive",name: "nat"};}
		, ir=>{ir.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();}
		, ir=>{ir.types.find(t=>t.id==="host:meter.Box").host.targets=["javascript"];}
		, ir=>{ir.declarations.find(f=>f.id==="lean:Gauge.flip").result.ownership="copy";}
		, ir=>{ir.declarations.find(f=>f.id==="lean:Gauge.flip").source.extensions["lean-bridge.dev/host-members"]=[];}
	]){
		const ir=read();mutate(ir);assert.throws(()=>gaugeFieldContract(ir));
	}
});

const terminal={status: "completed",conclusion: "success",run_attempt: 1},c="226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const g=gaugeLane,repo={full_name: "seanmorris/lean-bridge"};
const run={...terminal,id: g.run,head_sha: g.verifier,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/"+g.workflow,head_branch: "ci/vo1224-zend-gauge/"+g.verifier};
const job={...terminal
	, id: g.job
	, run_id: g.run
	, head_sha: g.verifier
	, name: g.title
	, labels: ["ubuntu-24.04"]
	, runner_group_name: "GitHub Actions"
	, runner_name: "test runner"
	, started_at: "2026-12-10T03:00:00Z",completed_at: "2026-12-10T03:10:00Z"
	, steps: ["Run actions/checkout@v6","Run actions/checkout@v6",...g.setup,g.execution,g.uploadStep].map(name=>({name,status: "completed",conclusion: "success"}))};
const sha="1".repeat(64),a={
	id: 123
	, name: "zend-gauge-"+c+"-"+g.verifier
	, size_in_bytes: 4200
	, digest: "sha256:"+sha
	, expired: false
	, workflow_run: {id: g.run,head_sha: g.verifier}
	, created_at: "2026-12-10T03:09:00Z"};
const events=[
	"Two independent author roots, six reproducible handoffs, sixteen relocated executions."
	, "SHA256 digest of uploaded artifact is "+sha
	, "Artifact "+a.name+" has been successfully uploaded! Final size is 4200 bytes. Artifact ID is 123"];
test("Gauge replay requires the original successful job, completed installs, and its own non-expired upload",()=>{
	const args=[run,job,{total_count: 1,artifacts: [a]},a,events];
	gaugeUpload(...args);
	for(const mutate of [
		env=>{env[0].head_branch="master";}
		, env=>{env[1].run_attempt=2;}
		, env=>{env[1].steps.find(s=>s.name===g.execution).conclusion="skipped";}
		, env=>{env[1].steps.shift();}
		, env=>{env[2].total_count=2;}
		, env=>{env[3]={...env[3],id: 456};}
		, env=>{env[3].expired=true;}
		, env=>{env[4].shift();}
		, env=>{env[4][1]="SHA256 digest of uploaded artifact is "+"2".repeat(64);}
	]){
		const copy=structuredClone(args);mutate(copy);assert.throws(()=>gaugeUpload(...copy));
	}
});
