/** @file Three closed public signatures need both authors and genuine compiler rejection controls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkSpecializationControls,specializationCaller,specializationSdkPositions,specializationTrees} from "../scripts/lib/successor-native-specializations.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("specialization controls cannot substitute open names, a missing recovery, or another installed public header",async ()=>{
	const old=JSON.parse(read("docs/evidence/candidate-226b7fe8/native-specializations.json")),rows=[];
	for(const route of old.routes)
	{
		const path=route.route,form=path==="ordinary-source"?"ordinary":"reviewed";
		for(const prior of route.rows)
		{
			const profile=prior.host;
			const caller=sha256(await specializationCaller(form,profile,read)),header=sha256("moved/"+profile);
			const row={profile,path,header,caller,tree: specializationTrees[form],binding: route.binding,receipt: route.receipt,model: route.model,runtime: prior.runtime,manifest: prior.manifest,checks: prior.checks,stdout: sha256("specialization-ok:"+prior.checks+"\n"),archive: {path: "archives/specialized-1.0.0-"+profile+".tar.gz",sha256: sha256(path+profile)},sites: ["generic/signature","implicit/signature","instance/signature"]};
			rows.push(row);const controls={...prior.probes,header};await checkSpecializationControls(row,{controls});
			for(const change of [p=>{delete p.refused.echo;},p=>{p.header=prior.header;},p=>{p.recovery=false;}])
			{const bad=structuredClone(controls);change(bad);await assert.rejects(checkSpecializationControls(row,{controls: bad}));}
			await assert.rejects(specializationCaller(form,profile,()=>Buffer.from("no call")));
		}
	}
	assert.equal((await specializationSdkPositions(rows)).length,12);
	await assert.rejects(specializationSdkPositions(rows.slice(1)));
	const extra=structuredClone(rows);extra[1].sites.push("generic/result");await assert.rejects(specializationSdkPositions(extra));
});
