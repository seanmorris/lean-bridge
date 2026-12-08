/** @file Admit only the four primitive value positions observed on every declared Perl ABI and install mode. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { installedSuiteLanes,perlFieldOrigin,perlStructuredOrigin } from "./candidate-installed-origin.mjs";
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
	return addPerlPositions(exact,ledger,read,"primitive");
}
/**
 * Join field positions only after every install has passed.
 *
 * @param exact - Current candidate cells.
 * @param ledger - Pinned selection of original job and upload.
 * @param read - Immutable compact receipt reader.
 */
export function addPerlRecordCells(exact,ledger,read)
{
	return addPerlPositions(exact,ledger,read,"record");
}
/**
 * Preserve the eight accepted direct array/record positions. Add only the remaining observed positions.
 *
 * @param exact - Earlier accepted candidate evidence.
 * @param ledger - Immutable producer, archive and receipt pins.
 * @param read - Receipt reader.
 */
export function addPerlStructuredCells(exact,ledger,read)
{
	return addPerlPositions(exact,ledger,read,"structured");
}
/**
 * Apply the shared archive, CPAN and ABI gates before adding suite-specific positions.
 *
 * @param exact - Accumulated coverage.
 * @param ledger - Immutable selection.
 * @param read - Receipt reader.
 * @param suite - Primitive callbacks, record fields, or structured callbacks.
 */
function addPerlPositions(exact,ledger,read,suite)
{
	const record=suite==="record",structured=suite==="structured",multi=record||structured;
	const pin=structured?ledger.perlStructuredCallbacks:record ? ledger.perlRecordFields : ledger.perlCallables;if(!pin) return 0;
	const l=multi?(structured?perlStructuredOrigin:perlFieldOrigin)(pin.run,pin.job):installedSuiteLanes.perl,bytes=read(l.only),r=JSON.parse(bytes);
	const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>Number.isSafeInteger(n)&&n>0;
	assert.equal(sha256(bytes),pin.sha256);assert.equal(ledger.candidate,corpusCandidate);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,l.scope??"installed-four-abi-perl-primitive-callables",corpusCandidate,l.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.upload,r.hosted.digest],[l.run,l.job,1,pin.upload,pin.digest]);
	assert.ok(positive(pin.voComment) && positive(pin.upload) && positive(r.hosted.bytes) && r.hosted.bytes<=l.maxMiB*1024**2);
	assert.match(pin.digest,/^sha256:[a-f0-9]{64}$/u);
	if(multi)
	{assert.equal(r.hosted.conclusion,"success");assert.equal(bytes.toString(),canonicalJson(r));}
	assert.equal(r.test,structured?"923d8b10907e4d07e59f63a4dd0f1d36f4051ac46ef89bede5ee5d968242e791":record ? "d1545f7d2d3e36cb9daeef3376a018790f8c067a696670c89422fc1b0d3615c5" : "7143652fd0ff674d36e4245d481532be7dea551a4955f1e69edb80f842f0ecbe");
	assert.equal(r.caller,structured?"74dcbf42b03b7e87d817ea771f624d4f97f0f09a0b3c1c902bf62e61f1bf8c00":record ? "8e413d1dbb177e7785b0da020c7890ed9393e80af91307cef63dff2aa6cb5e89" : "1231452ddc6e770c9a2425999d19d005e614e72aab82ca015434ad25a9d51baf");hash(r.log);hash(r.comparison);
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
		if(record) assert.deepEqual(row.positions,[...Object.values(primitiveFields),"array","record"]);
		else assert.deepEqual(row.positions.map(p=>[p.shape,p.positions]),expectedCallableScopes(true)[structured?"structured-callables":"callables"]);
		if(structured) for(const p of row.positions)
		{assert.equal(p.export,"lean:Structured.call"+p.shape[0].toUpperCase()+p.shape.slice(1));assert.match(p.callback,/^bridge:Callback[a-f0-9]{20}$/u);}
		assert.deepEqual(row.packages.map(p=>p.role).sort(),["component","runtime"]);
		const app=row.packages.find(p=>p.role==="component"),rt=row.packages.find(p=>p.role==="runtime");
		assert.deepEqual([app.name,app.version,rt.name],[structured?"LeanBridge-Structured":record ? "LeanBridge-Collections" : "LeanBridge-Callables","1.000","LeanBridge-Runtime"]);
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
			const identities=multi ? [i.semantic,i.interpreter] : [i.abi,i.interpreter,i.stdout];identities.forEach(hash);
			const op=i.mode==="prebuilt-only" ? "prebuilt-xs" : "generated-xs-only";assert.deepEqual(i.operations,[op,op]);
			if(tools.has(i.configuration)) assert.deepEqual(identities,tools.get(i.configuration));else tools.set(i.configuration,identities);
		}
		const cells=record ? row.positions.map(shape=>({shape,positions: ["field"]})) : row.positions;
		for(const {shape,positions} of cells) for(const p of positions)
		{
			const id=["perl",shape,row.path,p].join("/");
			if(structured && ["array","record"].includes(shape) && ["parameter","result"].includes(p))
			{assert.equal(exact.get(id)?.evidence,"perl-collection-exports",id);continue;}
			assert.ok(!exact.has(id));pending.push(id);
		}
	}
	for(const column of [0,1]) assert.equal(new Set([...tools.values()].map(v=>v[column])).size,4);
	assert.equal(runtimes.size,1);assert.equal(components.size,2);assert.equal(pending.length,structured?52:record ? 42 : 152);
	for(const id of pending) exact.set(id,{evidence: l.only,voComment: pin.voComment});return pending.length;
}
