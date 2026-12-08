/** @file Join independently qualified functions and callbacks without claiming an unexercised recursive field. */
import assert from "node:assert/strict";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {jvmRecursiveCallableRejections} from "../../tests/helpers/jvm-recursive-callable-types.mjs";
import {aliasPositions,nestedAliasCallbacks} from "./candidate-nested-alias.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const name="jvm-recursive",hosts=["java","kotlin"],routes=["ordinary","reviewed"];
const types=["parameter","result","callback-parameter","callback-result"];
const trees=["f0cec6703c8d651e4f927a52bca96a522ba96dfcdd1a75c2bcdc68bea7d886ff","b3efca08f4353d67c58db9dc3394f299ccce64bfb9be16259ed9821206b7e4ac"];
const hash=x=>assert.match(x,/^[0-9a-f]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;
/**
 * Require both original uploads and both actual host programs before changing the release matrix.
 *
 * @param exact - Previously accepted positions.
 * @param ledger - Candidate and hosted artifact pins.
 * @param read - Local receipt reader.
 */
export function addJvmRecursiveCells(exact,ledger,read)
{
	const pin=ledger.jvmRecursive;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.verifier,r.run,r.job,r.attempt],[1,"installed-jvm-recursive",corpusCandidate,corpusCandidate,"796b10fabe12b6eb45140e59b41c61b9c9b92e84",48157781683,147801770456,1]);
	assert.ok(positive(pin.voComment));hash(r.log);assert.equal(r.log,pin.log);assert.equal(r.reviewSha,"c7a1d9cafa867da2e298c9a42b4c351790d7f1c118fc5c51507ce95aa3f8d72d");
	assert.deepEqual(r.routes.map(v=>v.route),routes);assert.deepEqual(Object.keys(pin.uploads).sort(),routes);
	const [a,b]=r.routes;assert.equal(a.pom,b.pom);assert.equal(a.runtime,b.runtime);
	for(const k of ["archive","upload","digest","receipt","model","binding","comparison"]) assert.notEqual(a[k],b[k],k);
	const keys=[];
	for(const [i,row] of r.routes.entries())
	{
		const {route,upload,bytes,digest,comparison,observations}=row;
		assert.deepEqual({upload,bytes,digest,comparison,observations},pin.uploads[route]);
		assert.ok(positive(upload) && positive(bytes) && bytes<=160*1024**2);assert.match(digest,/^sha256:[0-9a-f]{64}$/u);
		assert.equal(row.tree,trees[i]);for(const k of ["archive","pom","receipt","model","binding","manifest","runtime","comparison"]) hash(row[k]);
		assert.deepEqual(Object.keys(row.callers).sort(),hosts);assert.deepEqual(Object.keys(observations).sort(),hosts);
		assert.notEqual(observations.java,observations.kotlin);
		for(const host of hosts)
		{
			const c=row.callers[host],java=host==="java";
			assert.deepEqual([c.profile,c.positions,c.checks,c.recursiveChecks,c.refusals],[host,types,java?257978:177270,java?661:658,java?23:27]);
			assert.equal(c.program,r.inputs["tests/fixtures/structured-callable-consumers/"+host+"-recursive."+(java?"java":"kt")]);
			assert.deepEqual(Object.keys(c.classes).sort(),["Api","Tree","TreeBranch","TreeLeaf"]);Object.values(c.classes).forEach(hash);
			assert.equal(Object.keys(c.libs).length,4);Object.values(c.libs).forEach(hash);
			for(const k of ["guide","structured","compiler","runtimeJava","program"]) hash(c[k]);hash(observations[host]);
			assert.deepEqual(c.dependencies.map(v=>v.mavenPath),["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/annotations/13.0/annotations-13.0.jar"]);
			for(const v of c.dependencies) hash(v.sha256);
			for(const p of types) keys.push([host,"recursive",i===0?"ordinary-source":"reviewed-ir",p].join("/"));
		}
	}
	assert.equal(new Set(keys).size,16);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

/**
 * Add only the nested callback alias (never its plain control, a field, or the recursive positions).
 *
 * @param exact - Coordinates already admitted by the candidate ledger.
 * @param ledger - Pins for the original Maven receipt and the independent supplementary replay.
 * @param read - Evidence file reader.
 */
export function addJvmNestedAliasCells(exact,ledger,read)
{
	const pin=ledger.jvmNestedAlias;if(!pin)return 0;const suite="jvm-nested-alias",raw=read(suite),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(positive(pin.voComment));assert.equal(r.scope,"installed-jvm-nested-alias");
	const {routes: bundle,...header}=r,original=read(name),donor=JSON.parse(original);assert.equal(sha256(original),ledger.jvmRecursive.sha256);
	assert.deepEqual({...header,scope: "installed-jvm-recursive",routes: bundle.map(({aliases,...row})=>{assert.ok(aliases);return row;})},donor);
	assert.equal(donor.candidate,corpusCandidate);assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(bundle.map(b=>b.route),routes);
	const ids=nestedAliasCallbacks(nativeRecursiveCallableReviewedIr()),keys=[];
	for(const [i,b] of bundle.entries())
	{
		const path=i===0?"ordinary-source":"reviewed-ir";assert.deepEqual(Object.keys(b.aliases),hosts);
		for(const h of hosts)
		{
			const a=b.aliases[h],c=b.callers[h],java=h==="java",reject=jvmRecursiveCallableRejections(h).find(v=>v.id==="recursive/alias-callback");
			assert.deepEqual([a.ids,a.positions,a.api,a.program,a.archive],[ids,aliasPositions,c.classes.Api,c.program,b.archive]);
			assert.deepEqual([a.rejection,a.codes],[sha256(reject.source),[reject.expectation.diagnostic].flat()]);
			assert.equal(a.stdout,JSON.stringify({profile: h,recursiveChecks: java?661:658})+"\n");
			assert.deepEqual(Object.keys(a.interfaces),["Alias","Plain"]);assert.notEqual(a.interfaces.Alias,a.interfaces.Plain);Object.values(a.interfaces).forEach(hash);
			assert.ok(exact.get([h,"recursive",path,"parameter"].join("/"))?.evidence===name);
			for(const pos of aliasPositions)keys.push([h,"alias",path,pos].join("/"));
		}
	}
	assert.equal(keys.length,8);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: suite,voComment: pin.voComment});return keys.length;
}
