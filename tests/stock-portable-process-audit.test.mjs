/** @file Reject any drift outside the locally built Rust executables. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {portableProcessAudit} from "../scripts/lib/stock-portable-process-audit.mjs";

const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));

const pins={
	nested: ["82bffa5bcf8524e2e5fc7782efc22718ecc533ebba46834f9937106bfd38793e",30]
	, "direct-fin": ["31fe766de4043057bfdbc3b3aede2ba5916d69ae1eb2c400b72df87c42fef0f8",12]
};
for(const [suite,[pin,count]] of Object.entries(pins))
	test(suite+" reconstructs every guarded portable install",async()=>{
		const raw=await read("portable-"+suite+"-process-audit");
		assert.equal(sha256(raw),pin);
		const receipt=JSON.parse(raw);
		assert.equal((await portableProcessAudit(suite,receipt)).positions.length,count);
		const [report]=Object.values(receipt.reports);
		report.executables[0].consumer="5".repeat(64);
		await assert.rejects(portableProcessAudit(suite,receipt));
	});

test("a new local Cargo build cannot mask a changed named install, caller or result",async()=>{
	const previous=await read("../candidate-226b7fe8/portable-nested-records");
	const old=JSON.parse(previous),row=JSON.parse(await read("portable-nested")).routes[0];
	const {route,mode}=row,upload=old.hosted.uploads[route+"-"+mode].id;
	for(const change of [
		local=>{local.rust[0].lock="1".repeat(64);}
		, local=>{local.rust[0].probes.code=101;}
		, local=>{local.python[1].observations.pop();}
		, local=>{local.ruby[0].source="2".repeat(64);}
		, local=>{local.rust[0].archive="3".repeat(64);}
	]) {
		const local=structuredClone(row.local);
		local.rust[0].executables.consumer="4".repeat(64);change(local);
		const report={scope: "historical-nested-by-name-control",product: old.candidate,route,mode,parent: sha256(previous),upload,local};
		await assert.rejects(portableProcessAudit("nested",async()=>report),/nested-ordinary-full-control/u);
	}
});
