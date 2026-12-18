/** @file A recursive callback or tree parameter cannot supply a record-field position. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {fieldProducer} from "./candidate-jvm-recursive-field-archive.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {checkFieldResults,fieldInputs,fieldPackage,fieldProfiles,fieldRoutes} from "./candidate-jvm-recursive-field.mjs";
const originals=[16322660184,16322195224],semantics=["b2fb7a3f6f3f62d61704b0220de3f4186b21f7b599bca9271445a7f3f67e7328","74a42ebeb20d39dda25da5ff4684e67a9fff84ec9823753a23a914cd12f904c0"];
const hash=x=>sha256(canonicalJson(x));
/**
 * Validate the installed evidence for recursive JVM record fields.
 *
 * @param r - Recorded package and application evidence for recursive JVM record fields.
 */
export function jvmRecursiveFieldKeys(r)
{
	const {hosted}=r;assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.run,hosted.job,hosted.attempt,r.inputs],
		[1,"installed-java-and-kotlin-recursive-record-fields",corpusCandidate,fieldProducer.verifier,fieldProducer.run,fieldProducer.job,1,fieldInputs]);
	assert.match(r.log,/^[a-f0-9]{64}$/u);
	const groups={},jars=new Set(),receipts=new Set(),runtimes=new Set(),keys=[];
	for(const v of [hosted.uploads,r.routes])assert.deepEqual(Object.keys(v).sort(),fieldRoutes);
	for(const [i,route] of fieldRoutes.entries())
	{
		const a=hosted.uploads[route],{semantic: s,group,trials,facades}=r.routes[route];assert.equal(a.id,originals[i]);
		assert.ok(a.bytes>0&&a.bytes<=192*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual([hash(s),s.tree,s.sites],[semantics[i],fieldInputs.trees[i],fieldInputs.sites]);const p=fieldPackage([s.package]);
		const jar=p.artifacts.find(f=>f.path.endsWith(".jar"));jars.add(jar.sha256);receipts.add(s.receipt);runtimes.add(p.runtimeIdentity);
		assert.deepEqual(trials.map(t=>t.semantic),[semantics[i],semantics[i]]);for(const t of trials)assert.match(t.original,/^[a-f0-9]{64}$/u);assert.notEqual(trials[0].original,trials[1].original);
		assert.deepEqual(Object.keys(s.observations).sort(),fieldProfiles);assert.deepEqual(Object.keys(facades).sort(),["","kotlin/"].flatMap(prefix=>["Api","Envelope","Tree","TreeBranch"].map(n=>prefix+n)).sort());
		for(const [k,lang] of fieldProfiles.entries())
		{
			const c=s.observations[lang],src=new URL("../../tests/fixtures/candidate-jvm-recursive-field/Consumer."+["java","kt"][k],import.meta.url);
			assert.equal(c.source,sha256(readFileSync(src)));assert.deepEqual(c.classes["package.jar"],{bytes: jar.bytes,sha256: jar.sha256});
			assert.ok(c.classes["classes/"+["Consumer","ConsumerKt"][k]+".class"].bytes>0);checkFieldResults(lang,c.results);
			assert.match(c.installed,/^[a-f0-9]{64}$/u);assert.equal(c.tools[0],"javac 22.0.2");assert.equal(c.runtimeModules.length,1);assert.match(c.runtimeModules[0],/^java\.base@22\.0\.2$/u);
			keys.push([lang,"recursive",route,"field"].join("/"));
		}
		assert.equal(s.observations.java.installed,s.observations.kotlin.installed);
		assert.deepEqual(s.observations.java.libraries,s.observations.kotlin.libraries);
		assert.match(group,/^[a-f0-9]{64}$/u);groups[route]=group;
	}
	assert.equal(hash(groups),r.comparison);assert.deepEqual([jars.size,receipts.size,runtimes.size],[2,2,1]);return keys;
}
/**
 * Register verified positions for recursive JVM record fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmRecursiveFieldCells(exact,ledger,read)
{
	if(!ledger.jvmRecursiveField)return 0;
	assert.deepEqual(ledger.jvmRecursiveField.verification,{run: 48376075565,job: 148561031406,artifact: 16321276505});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {field: ["jvmRecursiveField","5d2f000ea4b2b35e7064172d9b5d8b832dc970c63abaa8d1c4e1da8257d117b6"]},prefix: "jvm-recursive-",keys: jvmRecursiveFieldKeys});
}
