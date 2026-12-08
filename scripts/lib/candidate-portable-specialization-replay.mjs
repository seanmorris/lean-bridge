/** @file Validate finite Lean signatures and their independently installed portable clients. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {checkFinVendor,openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {specializedApplications} from "./candidate-specialization.mjs";
import {portableSignatureCounts,portableSignatureOutput,portableSignatureTrees} from "./candidate-specialization-portable.mjs";

export const portableSignatureVerifier="8ff8b4c5b866f38bf7e456e12ce2224f4acfddc5";
const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const client=h=>"tests/fixtures/specialization-consumers/"+h+"."+finLanguages[h].ext;
const boundary=h=>"scripts/fixtures/candidate-specializations/portable."+finLanguages[h].ext;
export const signaturePortableSources={client,boundary};

/**
 * Open the three real packages and match executable outputs, closure and compiler controls.
 *
 * @param args - Route, authenticated report, original archives, source hashes and hosted log.
 */
export async function replayPortableSignatureClients(args)
{
	const {root,route,receipt,identity,sources,c,modelBytes,events}=args;
	const all=Object.keys(finLanguages),rows={},names=["handoff","comparison.json","model.json","vendor","lean-bridge.exports.json",...route==="reviewed-ir"?["api.binding-ir.json"]:[]];
	const m=JSON.parse(modelBytes);assert.equal(identity.sourceTree,portableSignatureTrees[route]);assert.deepEqual(c.contract,specializedApplications(m.bindingIr));
	assert.deepEqual([c.cohort,c.unavailable],["portable",all.filter(h=>!Object.hasOwn(c.runs,h))]);
	assert.match(c.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(c.tools.rustc,/^rustc 1\.90\.0 /u);assert.match(c.tools.cargo,/^cargo 1\.90\.0 /u);
	for(const h of all)
	{
		const p=receipt.packages.find(x=>x.target===finLanguages[h].target),a=p.artifacts[0];
		const {members,embedded,base,inner,lock,distribution}=await openPortableRelease(join(root,"handoff"),p,"specialized","lean_specialized","lean-bridge-ordinary-python-package");
		assert.deepEqual(members.get(base+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(members.get(base+"component/binding-ir.json")),m.bindingIr);
		assert.deepEqual([embedded.sourceIdentity,embedded.bindingIrSha256,embedded.runtimeIdentity],[m.sourceIdentity,identity.binding,p.runtimeIdentity]);
		assert.equal(sha256(members.get(base+"runtime.json")),p.runtimeIdentity);
		const facts={archive: a.sha256,inner,inventory: sha256(canonicalJson(embedded.files)),runtime: p.runtimeIdentity};rows[h]=facts;
		if(h==="rust")facts.vendor=await checkFinVendor(join(root,"vendor"),lock);
		if(!Object.hasOwn(c.runs,h))continue;
		const traces=h==="python"?c.runs[h]:[c.runs[h]];
		if(h==="python")
		{
			const lines=members.get(distribution+".dist-info/METADATA").toString().split("\n\n",1)[0].split("\n");assert.ok(lines.includes("Requires-Python: >=3.11"));
			const requires=lines.filter(x=>x.startsWith("Requires-Dist: ")).map(x=>x.slice(15));
			if(requires.length)assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);
			assert.deepEqual(traces.map(t=>[t.version,t.resolvedOffline,t.inner,t.requires]),["3.11.18","3.12.16"].map(v=>[v,true,inner,requires]));
			assert.notEqual(traces[0].interpreter,traces[1].interpreter);assert.equal(traces[1].dependency,null);
			if(requires.length)
			{
				const version="4.16.0",archive="typing_extensions-"+version+"-py3-none-any.whl",b=await readFile(join(root,archive));names.push(archive);
				assert.equal(sha256(b),pythonTypingWheels[version]);assert.deepEqual(traces[0].dependency,{name: "typing_extensions",version,archive,bytes: b.length,sha256: sha256(b)});
			}
			else assert.equal(traces[0].dependency,null);
		}
		for(const t of traces)
		{
			assert.deepEqual([t.archive,t.source,t.bounds],[a.sha256,sources[client(h)],sources[boundary(h)]]);
			assert.deepEqual(t.observations,[false,true].map(relocated=>({relocated,outputs: ["specialization-ok:"+portableSignatureCounts[h]+"\n",portableSignatureOutput]})));
			if(h==="rust")
			{
				assert.equal(t.registry,facts.vendor.archive);assert.equal(t.sourceRemoved,true);digest(t.lock);
				digest(t.executables.consumer);digest(t.executables.bounds);assert.notEqual(t.executables.consumer,t.executables.bounds);
				const source=xs=>"use specialized as api;\nfn main() { "+xs.map(n=>"let _ = api::"+n+";").join(" ")+" }\n";
				const refused=Object.fromEntries(["echo","choose","first","duplicate"].map(n=>[n,sha256(source([n]))]));
				assert.deepEqual(t.probes,{accepted: sha256(source(["echo_word","choose_word","first_text_word","double_word"])),refused,recovery: true});
			}
			else digest(t.interpreter);
		}
		const observed=sha256(canonicalJson(c.runs[h]));assert.equal(events.filter(s=>s===route+" "+h+" portable specialization clients "+observed).length,1);
		facts.runs=traces;facts.observation=observed;
	}
	assert.deepEqual((await readdir(root)).sort(),names.sort());return {rows,tools: c.tools,contract: c.contract,unavailable: c.unavailable};
}
