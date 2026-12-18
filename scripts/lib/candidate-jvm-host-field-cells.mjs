/** @file Ledger boundary for independently replayed Java and Kotlin host-object fields. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkJvmFieldInstall} from "./candidate-jvm-host-field-archive.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),routes=["ordinary","reviewed"];
const name="jvm-host-fields",digest="24ce7230d33296b32f159b84ec128b4f7ff3efc6f8c64e4e6e07a533934af2a3";
/**
 * Validate the installed evidence for Java and Kotlin host-object fields.
 *
 * @param r - Recorded package and application evidence for Java and Kotlin host-object fields.
 */
export function jvmHostFieldKeys(r)
{
	const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;
	assert.deepEqual([schemaVersion,candidate,verifier,r.scope],[1,corpusCandidate,"778b4985758bb8a02b260807773312ad9ec914a3","installed-jvm-host-object-fields"]);
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
	assert.equal(hash({inputs,controls}),"ce9ad9ff510042151dd43bfa4e9a4c52b74c207113f12194b663e92cb2fc1d1d");hex(r.log);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48267844555,148177717955,1]);
	const uploads=r.hosted.uploads;assert.deepEqual(Object.keys(uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	assert.equal(new Set(Object.values(uploads).map(a=>a.upload)).size,5);for(const [k,a] of Object.entries(uploads))
	{assert.ok(Number.isSafeInteger(a.upload)&&a.upload>0);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(a.bytes>0&&a.bytes<=(k==="control"?16:165)*1024**2);}
	assert.deepEqual([tools.runtime,tools.javac],["java.base@22.0.2","javac 22.0.2"]);assert.match(tools.java,/22\.0\.2/u);hex(tools.kotlinCompiler);
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assert.deepEqual(Object.keys(r.installs).sort(),["first","second"]);assert.deepEqual(trials[0].packs,trials[1].packs);
	assert.notEqual(trials[0].packs.ordinary.jar,trials[0].packs.reviewed.jar);
	for(const t of trials)
	{
		hex(t.tap);for(const m of [t.packs,t.results,r.installs[t.pass]])assert.deepEqual(Object.keys(m).sort(),routes);
		for(const route of routes)
		{
			const p=t.packs[route],i=r.installs[t.pass][route];assert.equal(hash(i),t.results[route].install);hex(t.results[route].report);
			checkJvmFieldInstall(p,i);assert.equal(p.tree,inputs.history.default[route].tree);assert.deepEqual(p.sites,{type: "lean:Gauge.Pair",fields: ["lead","spare"],operation: "Gauge.flip"});
			[p.binding,p.runtime,p.publicIr,p.manifest,p.members,p.receipt,p.jar,p.pom,p.jni.sha256,p.component,p.classes.java,p.classes.kotlin].forEach(hex);
			if(route==="reviewed")assert.equal(p.publicIr,inputs.reviewedInput);
			assert.deepEqual(p.artifacts.map(a=>[a.path,a.sha256]),[["archives/workshop-1.0.0.jar",p.jar],["archives/workshop-1.0.0.pom",p.pom]]);
		}
	}
	return ["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(a=>h+"/host-object/"+a+"/field"));
}
/**
 * Register verified positions for Java and Kotlin host-object fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmHostFieldCells(exact,ledger,read)
{
	const pin=ledger.jvmHostFields;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),digest);assert.equal(pin.sha256,digest);
	assert.equal(pin.log,r.log);assert.equal(pin.comparison,r.comparison);assert.deepEqual(pin.hosted,r.hosted);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const keys=jvmHostFieldKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
