/** @file Admit only the four primitive value positions observed on every declared Perl ABI and install mode. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { installedSuiteLanes } from "./candidate-installed-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { perlProofConfigs,perlProofModes } from "./candidate-perl-proof.mjs";

/**
 * A partial ABI matrix, an historical package or a comparison without a VO
 * receipt earns nothing. Validate both complete routes before mutating the map.
 *
 * @param exact - Current candidate cells.
 * @param ledger - Reviewed candidate ledger.
 * @param read - Immutable compact receipt reader.
 */
export function addPerlCallableCells(exact,ledger,read)
{
	const pin=ledger.perlCallables;if(!pin) return 0;
	const bytes=read("perl-callables"),r=JSON.parse(bytes),l=installedSuiteLanes.perl;
	const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>Number.isSafeInteger(n)&&n>0;
	assert.equal(sha256(bytes),pin.sha256);assert.equal(ledger.candidate,corpusCandidate);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-four-abi-perl-primitive-callables",corpusCandidate,l.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.upload,r.hosted.digest],[l.run,l.job,1,pin.upload,pin.digest]);
	assert.ok(positive(pin.voComment) && positive(pin.upload) && positive(r.hosted.bytes) && r.hosted.bytes<=l.maxMiB*1024**2);
	assert.match(pin.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.equal(r.test,"7143652fd0ff674d36e4245d481532be7dea551a4955f1e69edb80f842f0ecbe");
	assert.equal(r.caller,"1231452ddc6e770c9a2425999d19d005e614e72aab82ca015434ad25a9d51baf");hash(r.log);hash(r.comparison);
	const routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
	assert.deepEqual(Object.keys(r.originals).sort(),passes);assert.deepEqual(Object.keys(r.evidence).sort(),passes);
	for(const p of passes)
	{
		hash(r.originals[p].tap);hash(r.originals[p].report);assert.deepEqual(Object.keys(r.evidence[p]).sort(),routes);
		for(const route of routes)
		{
			const proofs=r.evidence[p][route];assert.equal(proofs.length,8);proofs.forEach(hash);assert.equal(new Set(proofs).size,8);
		}
	}
	assert.deepEqual(r.rows.map(x=>x.path),routes);
	const pending=[],tools=new Map(),runtimes=new Set(),components=new Set();
	for(const row of r.rows)
	{
		for(const h of [row.receipt,row.model,row.binding,row.sourceTree]) hash(h);
		assert.deepEqual(row.positions.map(p=>[p.shape,p.positions]),expectedCallableScopes(true).callables);
		assert.deepEqual(row.packages.map(p=>p.role),["component","runtime"]);
		const [app,rt]=row.packages;
		assert.deepEqual([app.name,app.version,rt.name],["LeanBridge-Callables","1.000","LeanBridge-Runtime"]);
		assert.deepEqual(app.requires,[{ecosystem: "cpan",name: rt.name,version: rt.version}]);assert.deepEqual(rt.requires,[]);
		hash(rt.runtimeIdentity);assert.equal(app.runtimeIdentity,rt.runtimeIdentity);
		for(const p of row.packages)
		{
			assert.deepEqual([p.ecosystem,p.target,p.profile],["cpan","cpan","native-library-v1"]);assert.equal(p.artifacts.length,1);
			const [a]=p.artifacts;assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");hash(a.sha256);assert.ok(positive(a.bytes));
			(p.role==="runtime" ? runtimes : components).add(a.sha256);
		}
		assert.deepEqual(row.installs.map(i=>[i.configuration,i.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));
		for(const i of row.installs)
		{
			for(const h of [i.abi,i.stdout,i.interpreter]) hash(h);
			const op=i.mode==="prebuilt-only" ? "prebuilt-xs" : "generated-xs-only";assert.deepEqual(i.operations,[op,op]);
			const identities=[i.abi,i.interpreter,i.stdout];
			if(tools.has(i.configuration)) assert.deepEqual(identities,tools.get(i.configuration));else tools.set(i.configuration,identities);
		}
		for(const {shape,positions} of row.positions) for(const p of positions)
		{
			const id=["perl",shape,row.path,p].join("/");assert.ok(!exact.has(id));pending.push(id);
		}
	}
	for(const column of [0,1]) assert.equal(new Set([...tools.values()].map(v=>v[column])).size,4);
	assert.equal(runtimes.size,1);assert.equal(components.size,2);assert.equal(pending.length,152);
	for(const id of pending) exact.set(id,{evidence: "perl-callables",voComment: pin.voComment});return pending.length;
}
