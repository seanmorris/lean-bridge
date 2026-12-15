/** @file No compiler control, archive identity or installed result can change during a guarded replay. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {managedProcessAudit} from "../scripts/lib/stock-managed-process-audit.mjs";

const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));
test("both guarded managed proof releases reconstruct across all three languages",async()=>{
	const raw=await read("managed-proof-process-audit");
	assert.equal(sha256(raw),"5b4871e0d514f0545e2634cf38ac09d8852ee788700d1c54bf20c10bc1ece44b");
	const r=JSON.parse(raw);
	assert.equal((await managedProcessAudit("proof",r)).positions.length,12);
	for(const change of [
		v=>{delete v.reports["proof-earlier-jvm"];}
		, v=>{v.reports["proof-repaired-dotnet"].deployed.reverse();}
		, v=>{v.reports["proof-earlier-jvm"].deployed.push("1".repeat(64));}
	]) {
		const altered=structuredClone(r);change(altered);
		await assert.rejects(managedProcessAudit("proof",altered));
	}
});
test("a fresh deployment hash cannot hide a changed result or missing negative proof caller",async()=>{
	const {releases}=JSON.parse(await read("managed-proof-dotnet"));
	for(const change of [
		c=>{delete c.negative;}
		, c=>{c.relocated="wrong";}
		, c=>{c.archive="1".repeat(64);}
	]) {
		const app=structuredClone(releases.earlier.application);
		const client=app.installs[0].clients.dotnet;
		client.deployed="2".repeat(64);change(client);
		await assert.rejects(managedProcessAudit("proof",async()=>app),/proof-earlier-dotnet/u);
	}
});
