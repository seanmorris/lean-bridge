/** @file Attribute only the asynchronous cursor calls in the already executed Java and Kotlin applications. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workerReview,checkWorkerDeliveryTrial,workerDonor} from "./candidate-jvm-worker-delivery.mjs";
import {checkedWorkerCursorContract} from "./candidate-worker-cursor-contract.mjs";

const hash=v=>sha256(canonicalJson(v));
export const deliveryReceipt="535e822b312448b9c26bd53089a380be2cac3989fac08dac449395a96b8b8e66";
const expectedInputs={"Jobs.lean": "08c6473bc8e6aa49af5ef1be5be93c020f5987548ced5dcdc0f0fd0575948570","Installed.java": "216e1dd1f8f327db2ce45ddccf46f293a9fc8b5654330a562686f462f366c99f","InstalledKtClient.kt": "55b3064ca530b908d297e8052a10139ed079e4fca325655d2f27a65f92fe6b6e"};
const mains={java: "Installed",kotlin: "InstalledKtClientKt"};
/**
 * Identify the JVM worker cursor source inputs.
 *
 * @param get - Read a pinned source file by path.
 */
export function jvmCursorSources(get)
{
	const terms={
		"Jobs.lean": ["BaseIO (Task (Except Box (Option Box)))","if ← c.first.swap false then return .ok (some c.box)","if c.fail then .error c.box else .ok none"]
		, "Installed.java": ["for(boolean fail:new boolean[]{false,true})","a.boxes(x,fail).subscribe(sink);check(!sink.first.isDone());sink.s.request(1);","get(sink.first)==x && !sink.end.isDone()","sink.s.request(1);var error=get(sink.end);","error instanceof BoxesStepError e && e.payload(Box.class)==x","else check(error==null);","get(stale.end) instanceof IllegalStateException","get(idle.end) instanceof CancellationException"]
		, "InstalledKtClient.kt": ["val cold: Flow<Installed.Box> = a.boxes(x,false)","cold.single()===x && cold.first()===x","a.boxes(x,true).toList(); error(\"missing step error\")","catch(e:BoxesStepError){check(e.payload(Installed.Box::class.java)===x)}","cold.first(); error(\"stale publisher\")"]
	};
	const inputs={};for(const [file,need] of Object.entries(terms))
	{
		const b=get(file),s=b.toString();for(const term of need)assert.ok(s.includes(term),file+": "+term);
		inputs[file]=sha256(b);
	}
	assert.deepEqual(inputs,expectedInputs);return inputs;
}
/**
 * Check the JVM cursor binding against the recorded evidence.
 *
 * @param ir - Public binding IR for this author route.
 * @param evidence - Recorded producer observations.
 */
export function jvmCursorContract(ir,evidence)
{
	const specs=[{open: "Jobs.boxes",next: "Jobs.next",close: "Jobs.close"},{open: "Jobs.ioBoxes",next: "Jobs.ioNext",close: "Jobs.ioClose"}];
	return checkedWorkerCursorContract(ir,evidence,{specs,flagArgument: true,review: workerReview});
}
/**
 * Validate the JVM worker cursor package and manifest.
 *
 * @param options - Generated JVM API and archive contents.
 * @param options.ir - Public binding IR for this author route.
 * @param options.evidence - Recorded producer observations.
 * @param options.entries - Package entries supplied by the installer.
 * @param options.manifest - Manifest of the installed package.
 */
export function jvmCursorPackage({ir,evidence,entries,manifest})
{
	const sites=jvmCursorContract(ir,evidence),ns="org/leanbridge/workshop",base="META-INF/lean-bridge/generated/src/main/";
	assert.equal(manifest.namespace,ns.replaceAll("/","."));
	const files={java: base+"java/"+ns+"/Api.java",kotlin: base+"kotlin/"+ns+"/kotlin/Api.kt"};
	const facades={};for(const [h,f] of Object.entries(files))
	{
		const b=entries.get(f),s=b.toString();assert.equal(manifest.files[f].sha256,sha256(b));
		for(const n of ["boxes","ioBoxes"])
		{
			if(h==="java")assert.ok(s.includes("java.util.concurrent.Flow.Publisher<T0> "+n+"(T0 a0"+(n==="boxes"?", boolean a1":"")+") {"));
			else
			{const tick=String.fromCharCode(96);assert.ok(s.includes("fun "+tick+n+tick+"("));assert.ok(s.includes("kotlinx.coroutines.flow.Flow<T0> = binding."+tick+n+tick+"(")&&s.includes(".asLeanFlow()"));}
		}
		facades[h]=sha256(b);
	}return {sites,facades};
}
/**
 * Derive JVM cursor observations from the verified delivery.
 *
 * @param delivery - Callback delivery mode selected for the build.
 * @param donor - Original worker build records.
 * @param verified - Independently verified build records.
 * @param inputs - Pinned source files and tool inputs.
 */
export function deriveJvmCursors(delivery,donor,verified,inputs)
{
	assert.equal(hash(delivery),deliveryReceipt);assert.equal(hash(donor),workerDonor);assert.deepEqual(inputs,expectedInputs);
	assert.deepEqual(Object.keys(verified).sort(),["ordinary","reviewed"]);
	const routes={};for(const route of ["ordinary","reviewed"])
	{
		const p=donor.packs[route],facts=verified[route];assert.equal(p.ir,workerReview);assert.equal(donor.authors[route].lean,inputs["Jobs.lean"]);
		assert.deepEqual(Object.keys(facts).sort(),["facades","sites"]);assert.deepEqual(Object.keys(facts.facades).sort(),["java","kotlin"]);
		for(const v of Object.values(facts.facades))assert.match(v,/^[a-f0-9]{64}$/u);
		assert.deepEqual(facts.sites.map(s=>[s.protocol.open,s.mode]),[["Jobs.boxes","async-iterator"],["Jobs.ioBoxes","async-iterator"]]);
		assert.deepEqual(delivery.archives[route],{receipt: p.receipt,artifacts: p.artifacts});
		const pair=delivery.report.groups[route];assert.deepEqual(pair.map(t=>t.pass),["first","second"]);assert.deepEqual(pair[0].semantic,pair[1].semantic);
		const trials=pair.map(t=>{
			const semantic=checkWorkerDeliveryTrial(t,t.pass,donor.packs,route),clients={};
			for(const [host,main] of Object.entries(mains))
{
				const file=host==="java"?"Installed.java":"InstalledKtClient.kt",runs=t.semantic.outputs.filter(v=>v.main===main);
				assert.equal(delivery.report.inputs[file],inputs[file]);assert.equal(runs.length,4);
				clients[host]={source: inputs[file],entryClass: t.semantic.compiled[main+".class"],outputs: hash(runs)};
}
			return {pass: t.pass,semantic,clients};
		});
		routes[route]={receipt: p.receipt,tree: p.tree,binding: p.ir,jar: p.artifacts[0].sha256,pom: p.artifacts[1].sha256,interfaces: p.classes,...facts,trials};
	}
	assert.deepEqual(verified.ordinary.sites,verified.reviewed.sites);assert.notEqual(routes.ordinary.jar,routes.reviewed.jar);
	return {schemaVersion: 1,scope: "installed-java-kotlin-async-iterator",candidate: delivery.candidate,delivery: deliveryReceipt,donor: workerDonor,inputs,routes,hosted: delivery.hosted,comparison: delivery.comparison,log: delivery.log};
}
