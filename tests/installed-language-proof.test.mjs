/** @file Check proof erasure through installed language bindings. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {languageProofClients,languageProofTest} from "../scripts/lib/language-proof-acceptance.mjs";
import {checkPackagedProofPythonFloors,checkProofPythonRoute} from "../scripts/lib/candidate-proof-python.mjs";
import {languageProofOrigin,languageProofRun as run,languageProofVerifier as verifier} from "../scripts/lib/installed-language-proof-origin.mjs";
import {namedReleaseWheelReport} from "../scripts/lib/successor-scripting-null-install.mjs";
test("language runners use the original positive and rejected client on both products",()=>{
	for(const rev of ["c601940973e36c37c08b118f29538180f435b2ae","f3376a057d6bef9e0a88ea157d7e21c4245dfcf9"])
{
		const src=p=>execFileSync("git",["show",rev+":"+p]),original=src("tests/direct-proof-erasure-language-installed.test.mjs");
		assert.equal(sha256(original),languageProofTest);
		for(const [p,c] of Object.entries(languageProofClients))
{
			assert.equal(sha256(src("tests/fixtures/direct-proof-erasure-consumers/"+p+"."+c.ext)),c.caller);
			assert.ok(original.toString().includes(JSON.stringify(c.invalid)));
}
}
});
test("an unrelated suite can fail, but a replay needs the exact successful suite, original job and upload",()=>{
	const product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9",job=150918479875,ref="ci/vo1224-installed-language-proof/"+verifier,repo={id: 12,full_name: "seanmorris/lean-bridge"};
	const r={id: run,head_sha: verifier,head_branch: ref,path: ".github/workflows/installed-language-proof.yml",repository: repo,head_repository: repo,event: "create",run_attempt: 1};
	const names=["Check out verifier","Check out immutable product","Match the original fixtures and install Lean","Verify the RubyGems application","Retain the ruby proof packages and installed clients"];
	const j={
		id: job
		, run_id: run
		, head_sha: verifier
		, status: "completed"
		, conclusion: "failure"
		, run_attempt: 1
		, name: "Packaged language proof signatures on "+product
		, runner_group_name: "GitHub Actions"
		, labels: ["ubuntu-24.04"]
		, started_at: "2026-12-13T00:01:00Z"
		, completed_at: "2026-12-13T00:04:00Z"
		, steps: names.map((name,i)=>({name,number: i+1,conclusion: "success"}))};
	const name="language-proof-ruby-"+product+"-"+verifier,d="c".repeat(64),a={id: 35,name,size_in_bytes: 100,digest: "sha256:"+d,expired: false,created_at: "2026-12-13T00:02:00Z",workflow_run: {id: run,head_sha: verifier,head_branch: ref,repository_id: 12,head_repository_id: 12}};
	const log=["SHA256 digest of uploaded artifact is "+d,"Artifact "+name+" has been successfully uploaded! Final size is 100 bytes. Artifact ID is 35","Language proof ruby paired "+d].map(s=>"2026-12-13T00:02:00Z "+s).join("\n");
	const check=(runMeta,jobMeta,artifact,logBytes)=>languageProofOrigin(product,"ruby",p=>{
		const responses={
			["runs/"+run]: runMeta
			, ["runs/"+run+"/attempts/1/jobs?per_page=100"]: {total_count: 2,jobs: [{id: 150918479760},jobMeta]}
			, ["runs/"+run+"/artifacts?per_page=100"]: {total_count: 1,artifacts: [a]}
			, "artifacts/35": artifact};
		if(p==="jobs/"+job+"/logs")return Buffer.from(logBytes);assert.ok(Object.hasOwn(responses,p));return Buffer.from(JSON.stringify(responses[p]));
	});
	assert.equal(check(r,j,a,log).hosted.upload,35);
	assert.throws(()=>check({...r,head_sha: product},j,a,log));
	assert.throws(()=>check(r,{...j,status: "in_progress"},a,log));
	assert.throws(()=>check(r,{...j,steps: j.steps.map((s,i)=>i===3?{...s,conclusion: "failure"}:s)},a,log));
	assert.throws(()=>check(r,j,{...a,digest: "sha256:"+"0".repeat(64)},log));
	assert.throws(()=>check(r,j,a,log.replace("Artifact ID is 35","Artifact ID is 36")));
});
test("a stock wheel must resolve by public name, from the exact file, without an undeclared dependency",()=>{
	const n="directprooferasure",wheel=n+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl",path="/feed/"+wheel,hash="b".repeat(64);
	const row={requested: true,is_direct: false,is_yanked: false,metadata: {name: n,version: "1.0.0"},download_info: {url: "file://"+path,archive_info: {hashes: {sha256: hash}}}};
	const check=r=>namedReleaseWheelReport(n,{version: "1",pip_version: "24.0",install: [r]},path,hash);
	assert.deepEqual(check(row).requested,[n+"==1.0.0"]);assert.equal(check(row).file,wheel);
	for(const altered of [{...row,is_direct: true},{...row,metadata: {...row.metadata,requires_dist: ["unexpected"]}},{...row,download_info: {...row.download_info,url: "file:///wrong.whl"}}])assert.throws(()=>check(altered));
});
test("new wheel checks keep both Python floors, exact inner identity and the original historical pins",async()=>{
	const data=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/direct-proof-language-python.json",import.meta.url)));
	for(const {route,python: p,build} of data.routes)
{
		checkProofPythonRoute(p,route,build);
		const check=(rows,inner=p.rows[0].innerReceipt)=>checkPackagedProofPythonFloors(rows,route,inner);
		check(p.rows);assert.throws(()=>check(p.rows.slice(0,1)));assert.throws(()=>check(p.rows,"0".repeat(64)));
		for(const mutate of [r=>r.reverse(),r=>{r[1].runs[1].relocated=false;},r=>{r[0].runs[0].result.diagnostic="import failed";}])
{
			const rows=structuredClone(p.rows);mutate(rows);assert.throws(()=>check(rows));
}
		assert.throws(()=>checkProofPythonRoute({...p,archiveSha256: "0".repeat(64)},route,build));
}
});
