/** @file Qualify only the IO, owned failure and host-object positions exercised by the authenticated native callers. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { checkJournalWheel,ioRoutes,nativeIoSuites } from "./candidate-native-io.mjs";
import { ioProducer } from "./candidate-native-io-origin.mjs";
import { checkIoTools,nativeIoCallers } from "./candidate-native-io-replay.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const hash=s=>assert.match(s,/^[0-9a-f]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;
const paths=["ordinary-source","reviewed-ir"],hostNames={c: "c",cpp: "cpp",cargo: "rust",pypi: "python"};
/**
 * Validate one compact receipt before projecting anything to the release matrix.
 *
 * @param suite - Producer selection.
 * @param pin - Upload and receipt identities from the evidence ledger.
 * @param raw - Original compact receipt bytes.
 */
function checkedReceipt(suite,pin,raw)
{
	assert.ok(Object.hasOwn(nativeIoSuites,suite));assert.equal(sha256(raw),pin.sha256);assert.ok(positive(pin.voComment));
	const r=JSON.parse(raw),h=r.hosted,target=nativeIoSuites[suite],workshop=suite.startsWith("workshop-");
	assert.equal(raw.toString(),canonicalJson(r));
	const lane=ioProducer(suite);assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.suite,r.target,r.source],[1,"installed-native-io",corpusCandidate,lane.verifier,suite,target,nativeIoCallers[suite]]);
	assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[lane.run,lane.job,1,pin.upload,pin.digest]);
	if(target==="cargo") assert.equal(h.conclusion,"success");
	assert.ok(positive(h.upload) && positive(h.bytes) && h.bytes<=256*1024**2 && ["success","failure"].includes(h.conclusion));assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
	hash(r.log);hash(r.comparison);hash(r.observations);checkIoTools(suite,r.versions);assert.equal(sha256(canonicalJson(r.versions)),r.toolchain);
	assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
	for(const p of Object.values(r.originals))
	{
		assert.equal(p.observations,r.observations);if(workshop) for(const phase of ["build","replay"])
		{hash(p[phase].tap);for(const name of ["ordinary","reviewed"]) hash(p[phase][name]);}
	}
	if(workshop) for(const p of Object.values(r.originals)) for(const phase of ["build","replay"]) for(const route of ["ordinary","reviewed"])
		assert.equal(p[phase][route],r.originals.first.build[route]);
	const routes=ioRoutes(suite);assert.deepEqual(r.routes.map(v=>v.route),routes);assert.deepEqual(r.packages.map(v=>v.route),routes);
	for(const [i,row] of r.routes.entries())
	{
		const pkg=r.packages[i];for(const k of ["component","archive","manifest","model","elaboration"]) hash(pkg[k]);
		for(const k of ["receipt","sourceTree","binding","runtime"]) hash(row[k]);
		assert.equal(row.profile,"native-"+hostNames[target]+(workshop ? "-host-v1" : "-io-v1"));assert.equal(row.runtime,r.routes[0].runtime);
		assert.equal(row.review,row.route==="reviewed" ? r.packages[0].model : null);
		assert.equal(row.artifacts.length,["pypi","cargo"].includes(target) ? 2 : 1);
		const component=row.artifacts.filter(a=>a.sha256===pkg.archive);assert.equal(component.length,1);
		for(const a of row.artifacts)
		{hash(a.sha256);assert.ok(positive(a.bytes));}
		if(target==="pypi") checkJournalWheel(suite,component[0].path);
		if(!workshop) hash(row.executed);
	}
	const last=r.routes.at(-1);assert.equal(last.binding,r.routes[0].binding);assert.notEqual(last.receipt,r.routes[0].receipt);
	if(workshop) assert.notEqual(r.packages[1].component,r.packages[0].component);
	return r;
}
/**
 * Require both CPython native extensions before awarding the single Python profile.
 * Workshop's third package is the independent Peer; it is not a third author route.
 *
 * @param exact - Existing qualified matrix rows.
 * @param ledger - Content-addressed pins.
 * @param read - Compact receipt byte reader.
 */
export function addNativeIoCells(exact,ledger,read)
{
	const entries=Object.entries(ledger.nativeIoCorpus??{}),records=new Map(),pending=new Map(),uploads=new Set();
	for(const [suite,pin] of entries)
	{
		assert.equal(ledger.candidate,corpusCandidate);const r=checkedReceipt(suite,pin,read(suite));assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);records.set(suite,r);
	}
	// Journal is projected from one source, one binding model and one runtime.
	// Platform-specific binaries and caller hashes legitimately differ.
	let journal;
	for(const [suite,r] of records) if(suite.startsWith("journal-"))
	{
		const graph=r.routes.map((v,i)=>[v.route,v.sourceTree,v.binding,v.runtime,r.packages[i].model]);
		if(journal) assert.deepEqual(graph,journal,"Installed Journal profiles disagree on the shared graph");
		else journal=graph;
	}
	for(const [suite,pin] of entries)
	{
		const r=records.get(suite),host=hostNames[r.target];
		if(host==="python")
		{
			if(suite!=="journal-python312" || !records.has("journal-python311")) continue;
			const other=records.get("journal-python311");for(const [i,p] of r.packages.entries())
			{
				assert.notEqual(p.archive,other.packages[i].archive);
			}
		}
		const claims=suite.startsWith("workshop-") ? [["eio","signature"],["declared-error","signature"],["host-object","parameter"],["host-object","result"]] : [["io","signature"]];
		for(const path of paths) for(const [shape,pos] of claims)
		{
			const id=[host,shape,path,pos].join("/");assert.ok(!exact.has(id) && !pending.has(id),id);
			pending.set(id,{evidence: suite,voComment: pin.voComment});
		}
	}
	for(const [k,v] of pending) exact.set(k,v);return pending.size;
}
