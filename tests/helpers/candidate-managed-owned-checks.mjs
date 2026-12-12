/** @file Do not admit missing/foreign uploads or replace the second install with a sibling receipt. */
import assert from "node:assert/strict";
import test from "node:test";
import "./candidate-owned-nuget-checks.mjs";
import "./candidate-owned-maven-checks.mjs";
import {addOwnedManagedCells} from "../../scripts/lib/candidate-owned-installed-cells.mjs";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkManagedOwnedOrigin,managedOwnedVerifier as verifier,repairedManagedOwnedVerifier,managedOwnedRoutes as routes,managedOwnedCounts} from "../../scripts/lib/candidate-managed-owned-origin.mjs";
import {checkManagedOwnedPass,managedOwnedSelections} from "../../scripts/lib/candidate-managed-owned-pass.mjs";

test("the exact native PHP receipt adds twenty distinct cases and rejects cross-wired installations",()=>{
	const load=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(load("ledger")),raw=load("owned-native-php"),m=new Map();
	assert.equal(addOwnedManagedCells(m,ledger,load,"php"),20);
	assert.ok(m.has("php-native/proof/reviewed-ir/callback-result"));assert.ok(!m.has("php-native/resource/reviewed-ir/result"));
	for(const mutate of [
		r=>{r.group="dotnet";}
		, r=>{r.hosted.job++;}
		, r=>{r.observations[1].routes[2]=r.observations[1].routes[0];}
		, r=>{r.sites.rows[0].api.layout="";}
		, r=>{r.sites.rows[2].contract.callback.reply=null;}
	]){
		const r=JSON.parse(raw);mutate(r);
		const changed=Buffer.from(canonicalJson(r)),pin={...ledger.ownedNativePhp,receipt: sha256(changed)},none=new Map();
		assert.throws(()=>addOwnedManagedCells(none,{...ledger,ownedNativePhp: pin},()=>changed,"php"));assert.equal(none.size,0);
	}
});

/**
 * Construct a first-attempt log with the selected verifier and its five matching uploads.
 *
 * @param repair - Select the repaired verifier and its additional capture events.
 */
function fixture(repair=false)
{
	const sha=repair?repairedManagedOwnedVerifier:verifier;
	const group="jvm",repo={full_name: "seanmorris/lean-bridge"}, ids={run: 100,job: 200};
	const head={head_sha: sha,status: "completed",conclusion: "success",run_attempt: 1};
	const run={...head,id: 100,repository: repo,head_repository: repo,event: "create",head_branch: (repair?"ci/vo1224-repaired-checked-jvm/":"ci/vo1224-checked-jvm/")+sha,path: ".github/workflows/candidate-managed-owned-checks.yml"};
	const day="2026-12-09T",steps=[
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify both revisions and install only the selected host's prerequisites"
		, "Rebuild and verify ordinary and reviewed packages twice in isolated installations"
		, ...routes.map(r=>"Retain "+r.replace("-"," ")+" archives")
		, "Retain both complete sets of observations"];
	const job={
		...head
		, id: 200
		, run_id: 100
		, name: "Two clean installs of the selected managed checked-record package"
		, labels: ["ubuntu-24.04"]
		, started_at: day+"00:00:00Z"
		, completed_at: day+"01:00:00Z"
		, steps: steps.map(name=>({name,conclusion: "success"}))};
	const h="8".repeat(64),events=["first","second"].flatMap((p,i)=>[group+"/"+p+": starting four independently installed package trials",...repair?[group+"/"+p+" observed actual cache-off builds "+String(i+1).repeat(64)]:[],group+"/"+p+" verified "+h]);
	events.push("Verified two fresh managed checked-record trials: "+h);
	const artifacts=[...routes,"observations"].map((r,i)=>{
		const a={name: "checked-jvm-"+r+"-"+sha,id: 300+i,size_in_bytes: 500+i,digest: "sha256:"+String(i).repeat(64),created_at: day+"00:50:00Z",workflow_run: {id: 100,head_sha: sha},expired: false};
		events.push("SHA256 digest of uploaded artifact is "+a.digest.slice(7),"Artifact "+a.name+" has been successfully uploaded! Final size is "+a.size_in_bytes+" bytes. Artifact ID is "+a.id);return a;
	});
	const log=events.map(x=>day+"00:50:00.000Z "+x).join("\n");return {group,ids,run,job,artifacts,log};
}
test("managed checked records require two ordered builds and all five uploads from the selected first attempt",()=>{
	const run=o=>checkManagedOwnedOrigin(o.group,o.ids,o.run,o.job,o.artifacts,o.log);
	assert.equal(Object.keys(run(fixture()).uploads).length,5);
	for(const alter of [
		o=>{o.run.head_branch="ci/vo1224-checked-php/"+verifier;}
		, o=>{o.job.run_attempt=2;}
		, o=>{o.run.head_repository={full_name: "unrelated/project"};}
		, o=>{o.artifacts.pop();}
		, o=>{o.artifacts[0].id=o.artifacts[1].id;}
		, o=>{o.artifacts[1].workflow_run.id++;}
		, o=>{o.artifacts[0].created_at="2026-12-10T00:00:00Z";}
		, o=>{o.artifacts[1].digest=o.artifacts[0].digest;}
		, o=>{o.job.steps.pop();}
		, o=>{o.log=o.log.replace("jvm/second verified ","jvm/first verified ");}
		, o=>{o.log=o.log.replace("jvm/second verified 8","jvm/second verified 0");}
	]) {const o=fixture();alter(o);assert.throws(()=>run(o));}
});

test("repaired ownership captures must come from the correct build window and independent roots",()=>{
	const read=o=>checkManagedOwnedOrigin(o.group,o.ids,o.run,o.job,o.artifacts,o.log,true);
	assert.deepEqual(read(fixture(true)).captures,["1".repeat(64),"2".repeat(64)]);assert.throws(()=>read(fixture()));
	for(const edit of [
		s=>s.replace("second observed actual","first observed actual")
		, s=>s.replace("2".repeat(64),"1".repeat(64))
		, s=>s.split("\n").map((v,i,rows)=>i===3?rows[4]:i===4?rows[3]:v).join("\n")
		, s=>s.replace("1".repeat(64),"not-a-digest")
	]){const o=fixture(true);o.log=edit(o.log);assert.throws(()=>read(o));}
});

test("all twelve reconstructed author inputs stay distinct; both pass receipts must name the same packages and installed consumers",async()=>{
	const trees=new Set(),read=p=>readFileSync(new URL("../../"+p,import.meta.url)),hash=v=>sha256(canonicalJson(v));
	for(const [group,counts] of Object.entries(managedOwnedCounts))
{
		const selections=await managedOwnedSelections(group,read),actual=[],rows=[],build=[];
		for(const route of routes)
{
			const selection=selections[route],a={source: {treeSha256: selection.tree},packages: [{archive: route}]},receipt=hash(a);
			const checks=Object.fromEntries(Object.entries(counts).map(([host,n])=>[host,route.endsWith("-full")?n:4]));
			trees.add(selection.tree);actual.push(a);rows.push({route,checks,receiptSha256: receipt});
			build.push({route,checks,selection,receipt,tree: selection.tree,packages: a.packages});
}
		const verify=(r,b,a,s)=>checkManagedOwnedPass(group,r,b,a,s,selections);
		verify(rows,build,actual,actual);
		for(const alter of [
			(r,b,a,s)=>{s[0]=s[1];}
			, (r,b)=>{b[1].selection=b[0].selection;}
			, (r,b)=>{b[3].packages=b[2].packages;}
			, r=>{r[1].checks=r[0].checks;}
			, r=>{r[3].receiptSha256=r[2].receiptSha256;}
			, r=>{r.pop();}
		]) {const args=[rows,build,actual,actual].map(v=>structuredClone(v));alter(...args);assert.throws(()=>verify(...args));}
}
	assert.equal(trees.size,12);
});
