/** @file Admit only the recursive and nested alias boundaries exercised by all CPAN installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlRecursiveSites} from "./candidate-perl-recursive-build.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),name="perl-recursive",routes=["ordinary-source","reviewed-ir"];
/**
 * Register verified positions for recursive Perl values and nested aliases.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPerlRecursiveCells(exact,ledger,read)
{
	const pin=ledger.perlRecursive;if(!pin)return 0;const b=read(name),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const {verifier,suite,test,rows}=r;
	assert.deepEqual([r.candidate,ledger.candidate,r.scope,r.schemaVersion,verifier,suite],[candidate,candidate,"four-abi-installed-recursive-cpan",1,"1103f3ed9baf6645114b305a0e9904221803c9eb","perl-recursive-callables"]);
	assert.deepEqual(r.hosted,pin.hosted);assert.deepEqual(r.hosted,{run: 48248784361,job: 148113739043,attempt: 1,upload: 16257919537,bytes: 109990039,digest: "sha256:d049f64fe99758863dc1b38d14841a2dd0c42b889e465900ea187d95dc6fa325"});
	assert.equal(r.log,pin.log);assert.equal(r.log,"471e99282a45db1e687f307c182360f821fdb4ca8540d8f252f949f3e74a6f46");
	assert.equal(r.comparison,pin.comparison);assert.equal(r.comparison,"6802a1662f1eaf427e8283ade019b2039b56d2a23880ea59cc5c53f6d672fac0");assert.equal(hash({candidate,verifier,suite,test,rows}),r.comparison);
	assert.equal(hash(r.inputs),"0e7c649d36085f2b4f54ec022c54bec49948c9fba400f1cbff85e8586e93c2a2");assert.equal(test,r.inputs["tests/"+suite+".test.mjs"]);
	assert.equal(hash(r.probes),"686da718022f890c903a78aa19226bad28cf0cb1c59a24fcddb5e089ed460670");assert.equal(hash(r.originals),"906a8d2bd7f20946051e92725274045a316628c143492883c7324a0bb6bdcf2d");
	const f="tests/fixtures/structured-callable-consumers/perl-recursive.pl",sites=perlRecursiveSites(nativeRecursiveCallableReviewedIr(),readFileSync(new URL("../../"+f,import.meta.url),"utf8"));
	assert.equal(r.programs.recursive,sites.source);assert.equal(r.programs.lifetimes,r.inputs[f.replace(".pl","-lifetimes.pl")]);
	assert.equal(hash(r.programs),"46c3a49b7d60ca0bef5bbcf0b7679c50ebf8ddb5418868bbefd3ff8cd707a6c2");
	assert.deepEqual(rows.map(v=>v.path),routes);assert.notEqual(rows[0].packages.component.archive.sha256,rows[1].packages.component.archive.sha256);assert.deepEqual(rows[0].packages.runtime,rows[1].packages.runtime);
	const pairs=perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])),keys=[];
	for(const row of rows)
	{
		assert.deepEqual(row.sites,sites);assert.equal(row.tree,r.trees[row.path]);assert.deepEqual(row.installs.map(i=>[i.configuration,i.mode]),pairs);
		assert.deepEqual(Object.keys(row.packages),["component","runtime"]);assert.equal(row.packages.component.name,"LeanBridge-Recursive");assert.equal(row.packages.runtime.name,"LeanBridge-Runtime");
		for(const i of row.installs)
		{
			const threaded=i.configuration.endsWith("-threaded");assert.deepEqual(i.outcome,{acyclic: 64983,capacity: 4096,checks: threaded?206:204,faults: 39045,ownership: 9,rejected: 325});hex(i.abi);
			for(const pass of ["first","second"])
			{const w=r.originals[pass].installRecords[[row.path,i.configuration,i.mode].join("/")];assert.equal(w.interpreter,i.interpreter);for(const v of [w.record,w.files,w.xs.component,w.xs.runtime])hex(v);}
		}
		for(const [shape,ps] of [["recursive",sites.contract.recursive],["alias",["callback-parameter","callback-result"]]])for(const p of ps)keys.push(["perl",shape,row.path,p].join("/"));
	}
	for(const t of Object.values(r.originals))assert.equal(Object.keys(t.installRecords).length,16);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
