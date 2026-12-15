/** @file Separate effect and lifetime observations in fresh installs from the donor's nominal-object evidence. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkWorkerDeliveryTrial,workerDonor,workerReview} from "./candidate-jvm-worker-delivery.mjs";
const name="jvm-worker-delivery",donorName="jvm-workers",hash=x=>sha256(canonicalJson(x)),hex=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Validate the installed evidence for Java and Kotlin effect and worker delivery signatures.
 *
 * @param r - Recorded package and application evidence for Java and Kotlin effect and worker delivery signatures.
 * @param d - Worker package evidence used to verify the deployed binaries.
 */
export function jvmDeliveryKeys(r,d)
{
	const v=r.report,rev="56a2c97488d812894ce8435fe71880eaddc0ae92";
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,v.schemaVersion,v.candidate,v.verifier,v.donor],[1,"installed-jvm-worker-delivery",corpusCandidate,rev,1,corpusCandidate,rev,workerDonor]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48272087269,148192240287,1]);
	assert.ok(Number.isSafeInteger(r.hosted.upload)&&r.hosted.upload>0&&r.hosted.bytes>0&&r.hosted.bytes<=2*2**20);assert.match(r.hosted.digest,/^sha256:[a-f0-9]{64}$/u);hex(r.log);
	assert.equal(r.comparison,hash(v));assert.equal(hash(v.inputs),"02ab4e9f5cb1311d1a8f21d7c3ed6e01356f8b29fdf98dfd2e563735ca1afe16");
	assert.equal(v.tools.javac,"javac 22.0.2");assert.match(v.tools.java,/22\.0\.2/u);hex(v.tools.compiler);assert.deepEqual(v.tools.modules,["java.base@22.0.2","jdk.unsupported@22.0.2"]);
	const routes=["ordinary","reviewed"],keys=[];for(const map of [v.groups,v.sites])assert.deepEqual(Object.keys(map).sort(),routes);
	assert.deepEqual(Object.keys(r.archives).sort(),["ordinary","peer","reviewed"]);
	for(const [route,{receipt,artifacts}] of Object.entries(d.packs))assert.deepEqual(r.archives[route],{receipt,artifacts});
	for(const route of routes)
	{
		assert.equal(d.packs[route].ir,workerReview);assert.equal(v.sites[route].publicIr,workerReview);assert.equal(hash(v.sites[route]),"de521d3e4a69102d5c75af33e5726b30b8aecbddbc1ede65df2781a989fdafc3");
		const trials=v.groups[route];assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assert.deepEqual(trials[0].semantic,trials[1].semantic);for(const t of trials)checkWorkerDeliveryTrial(t,t.pass,d.packs,route);
		for(const h of ["java","kotlin"])for(const s of ["io","eio","declared-error","task","cancellation"])keys.push([h,s,route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"));
	}
	return keys;
}
/**
 * Register verified positions for Java and Kotlin effect and worker delivery signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmDeliveryCells(exact,ledger,read)
{
	const p=ledger.jvmWorkerDelivery;if(!p)return 0;const b=read(name),r=JSON.parse(b),d=read(donorName);
	assert.deepEqual([r.candidate,ledger.candidate],[corpusCandidate,corpusCandidate]);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);
	assert.equal(p.sha256,"535e822b312448b9c26bd53089a380be2cac3989fac08dac449395a96b8b8e66");
	assert.equal(sha256(d),workerDonor);assert.equal(ledger.jvmWorkers.sha256,workerDonor);
	assert.deepEqual([r.log,r.comparison,r.hosted],[p.log,p.comparison,p.hosted]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
	const keys=jvmDeliveryKeys(r,JSON.parse(d));for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
