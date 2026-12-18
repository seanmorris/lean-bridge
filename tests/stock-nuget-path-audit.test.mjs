/** @file Keep temporary project differences separate from changes to supplied artifacts or results. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareNugetDeployments,nugetPathAudit} from "../scripts/lib/stock-nuget-path-audit.mjs";

const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/nuget-path-process-audit.json",import.meta.url));
test("the original NuGet packages and all three HostNull builds per author reconstruct",async()=>{
	assert.equal(sha256(bytes),"6c9198bb90d02e13aa6c88d5fd4b8ff354eb7056311664a3b053adc81dab4b9f");
	assert.equal(canonicalJson(await nugetPathAudit(JSON.parse(bytes))),bytes.toString());
	const changed=JSON.parse(bytes);
	changed.hostNull.traces.ordinary[1]=changed.hostNull.traces.ordinary[2];
	await assert.rejects(nugetPathAudit(changed));
});
test("recomputing the deployment digest cannot mask a different library, launch or dependency",()=>{
	const [a,,b]=JSON.parse(bytes).hostNull.traces.ordinary;
	const trace=({deployment,deployed})=>({deployment,deployed,relocated: "host-null-dotnet:22\n"});
	compareNugetDeployments(trace(a),trace(b));
	for(const change of [
		t=>{t.deployment["LeanBridge.HostNullDemo.dll"].sha256="1".repeat(64);}
		, t=>{delete t.deployment["Consumer.deps.json"];}
		, t=>{t.deployment["Consumer.dll"].bytes++;}
		, t=>{t.relocated="";}
		, t=>{t.deployment["Consumer.pdb"].sha256="short";}
	]) {
		const candidate=structuredClone(trace(b));change(candidate);
		candidate.deployed=sha256(canonicalJson(candidate.deployment));
		assert.throws(()=>compareNugetDeployments(trace(a),candidate));
	}
});
