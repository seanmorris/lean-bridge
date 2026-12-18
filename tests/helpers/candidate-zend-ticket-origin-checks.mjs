/** @file Verify the exact CI provenance and one successful upload before crediting Ticket calls. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {reprojectTicket} from "../../scripts/lib/candidate-zend-ticket-archive.mjs";
import {checkTicketUpload,ticketLane as l,ticketUpload} from "../../scripts/lib/candidate-zend-ticket-origin.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
test("direct Ticket replay rejects wrong tags, attempts, substituted bundles, and partial installations",()=>{
	const repo={full_name: "seanmorris/lean-bridge"},ok={status: "completed",conclusion: "success",run_attempt: 1};
	const run={...ok,id: l.run,repository: repo,head_repository: repo,head_sha: l.verifier,path: ".github/workflows/"+l.workflow,event: "create",head_branch: "ci/vo1224-"+l.tag+"/"+l.verifier};
	const cold=["Check out the exact Lean runtime sources for a cold build","Build the pinned shared wasm32 runtime when not restored"];
	const job={
		...ok
		, id: l.job
		, run_id: l.run
		, name: l.title
		, head_sha: l.verifier
		, labels: ["ubuntu-24.04"]
		, runner_group_name: "GitHub Actions"
		, runner_name: "runner"
		, started_at: "2026-12-10T04:50:00Z"
		, completed_at: "2026-12-10T05:00:00Z"
		, steps: [...l.setup,...cold,l.execution,l.uploadStep].map(name=>({name,status: "completed",conclusion: cold.includes(name)?"skipped":"success"}))
	};
	const a={...ticketUpload,name: "zend-ticket-"+corpusCandidate+"-"+l.verifier,expired: false,workflow_run: {id: l.run,head_sha: l.verifier},created_at: "2026-12-10T04:59:00Z"};
	const events=["ordinary","ordinary","reviewed","reviewed"].map(x=>x+": 16 named PHP-Wasm Ticket calls passed").concat([
		"4 independent builds, 64 named PHP-Wasm Ticket arrangements; both routes reproducible."
		, "SHA256 digest of uploaded artifact is "+a.digest.slice(7)
		, "Artifact "+a.name+" has been successfully uploaded! Final size is "+a.size_in_bytes+" bytes. Artifact ID is "+a.id
	]);
	const args=[run,job,{total_count: 1,artifacts: [a]},a,events];
	checkTicketUpload(...args);
	for(const change of [
		x=>{x[0].head_branch="master";}
		, x=>{x[1].run_attempt=2;}
		, x=>{x[1].conclusion="failure";}
		, x=>{x[1].steps.pop();}
		, x=>{x[1].steps.find(s=>s.name===cold[0]).conclusion="success";}
		, x=>{x[2].total_count++;}
		, x=>{x[3].id++;}
		, x=>{x[3].expired=true;}
		, x=>{x[3].digest="sha256:"+"0".repeat(64);}
		, x=>{x[4].shift();}
		, x=>{x[4].pop();}
	]) {
		const altered=structuredClone(args);change(altered);assert.throws(()=>checkTicketUpload(...altered));
	}
});
test("reprojection rejects an altered author even when filenames and producer claims are unchanged",async()=>{
	const root=await mkdtemp(join(tmpdir(),"ticket-check-"));
	try
	{
		const project=join(root,"project"),scratch=join(root,"scratch");await mkdir(project);await mkdir(scratch);
		await writeFile(join(project,"Owned.lean"),"def serial := 17\n");
		const load=async p=>{
			if(p==="tests/helpers/staged-quote-project.mjs")return {prepareStagedQuoteProject: dest=>writeFile(join(dest,"Owned.lean"),"def serial := 71\n")};
			assert.equal(p,"src/analyze/lean-project.mjs");return {inspectLeanProject: ()=>assert.fail("source mismatch must stop before inspecting the claimed model")};
		};
		await assert.rejects(reprojectTicket(root,"ordinary",load,"unused",scratch),{name: "AssertionError",message: /^Owned\.lean\b/u});
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
});
