/** @file Count documented Java/Kotlin fields only after replaying original exact Maven handoffs. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { nestedCheckedRecordJvmCounts as counts } from "../../tests/helpers/nested-checked-record-jvm-fixture.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { jvmFieldOrigin as lane,jvmFieldSteps } from "./candidate-native-field-origin.mjs";

const hosts=["java","kotlin"],paths=["ordinary-source","reviewed-ir"],shapes=[...Object.values(primitiveFields),"array","record"];
const full=["checked-record/parameter","checked-record/result","checked-record/field","fin/field","proof/field"],positive=v=>Number.isSafeInteger(v) && v>0;
const hash=s=>assert.match(s,/^[0-9a-f]{64}$/u);
const sources={java: "7282bbd34a8d75dc0d456e17f4ed10431695cc948c797ac40efeff88d293b186",kotlin: "9e5366e788b2c1539018bb541c047a0c18d442793a43d5b124962e84b202a322"};

/**
 * Stage the complete batch before recording any new positions.
 *
 * @param exact - Previously qualified cells.
 * @param ledger - Pinned release evidence.
 * @param read - Compact receipt reader.
 */
export function addJvmFieldCells(exact,ledger,read)
{
	const pending=new Map(),uploads=new Set(),pairs=new Map();
	const put=(host,shape,path,pos,suite,vo)=>{
		const id=[host,shape,path,pos].join("/"),prior=exact.get(id);
		if(prior)
		{
			const expected={nat: "structured-payload-fields",string: "structured-payload-fields",array: "jvm-array-field"};
			assert.ok(suite==="jvm-collections" && Object.hasOwn(expected,shape) && prior.evidence===expected[shape],id);return;
		}
		assert.ok(!pending.has(id));pending.set(id,{evidence: suite,voComment: vo});
	};
	for(const [suite,pin] of Object.entries(ledger.jvmFieldCorpus??{}))
	{
		assert.ok(Object.hasOwn(jvmFieldSteps,suite));const raw=read(suite),r=JSON.parse(raw),h=r.hosted;
		assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.suite,r.verifier],[corpusCandidate,corpusCandidate,1,"installed-jvm-fields",suite,lane.verifier]);
		assert.equal(sha256(raw),pin.sha256);hash(r.log);assert.ok(positive(pin.voComment));
		assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[lane.run,lane.job,1,pin.upload,pin.digest]);
		assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(positive(h.bytes) && h.bytes<=256*1024**2 && positive(h.upload) && !uploads.has(h.upload));uploads.add(h.upload);
		assert.ok(["failure","success"].includes(h.conclusion));
		if(suite==="jvm-collections")
		{
			for(const id of jvmCollectionKeys(r))put(...id.split("/"),suite,pin.voComment);
		}
		else
		{
			const [,route,mode]=/^jvm-nested-(ordinary|reviewed)-(full|result-only)$/u.exec(suite);assert.deepEqual([r.route,r.mode],[route,mode]);
			assert.equal(r.test,"95bdf280e4bc6505c62679efe97d5eae942336ae4e45fc669928d200f5544f43");
			for(const k of ["report","verification","tap","tools","runtime"]) hash(r[k]);
			for(const k of ["bindingIrSha256","compiledSha256","modelSha256","receiptSha256"]) hash(r.build[k]);
			assert.deepEqual(Object.keys(r.build.archives).sort(),["archives/nestedcheckedrecords-1.0.0.jar","archives/nestedcheckedrecords-1.0.0.pom"]);
			Object.values(r.build.archives).forEach(hash);assert.deepEqual(Object.keys(r.callers).sort(),hosts);
			assert.equal(r.counts.executions,6);
			for(const k of ["checks","rejections","hostRejections","recoveries","snapshots"]) assert.equal(r.counts[k],hosts.reduce((n,h)=>n+3*counts[h][mode][k],0));
			for(const host of hosts)
			{
				const c=r.callers[host];for(const k of ["source","classpath","api"]) hash(c[k]);
				assert.deepEqual(c.counts,counts[host][mode]);assert.deepEqual(c.positions,mode==="full" ? full : ["checked-record/result"]);
			}
			pairs.set(route+"/"+mode,{r,vo: pin.voComment,suite});
		}
	}
	for(const [i,route] of ["ordinary","reviewed"].entries())
	{
		const main=pairs.get(route+"/full"),out=pairs.get(route+"/result-only");if(!main || !out) continue;
		assert.notEqual(main.r.build.receiptSha256,out.r.build.receiptSha256);
		for(const h of hosts) for(const key of full)
		{const [s,pos]=key.split("/");put(h,s,paths[i],pos,main.suite,main.vo);}
	}
	for(const [id,facts] of pending) exact.set(id,facts);return pending.size;
}

/**
 * Recheck both installed Java/Kotlin caller reports before returning field coordinates.
 *
 * @param r - Independently replayed collections release.
 * @param verify - Optional additional dependency checks for the current product.
 */
export function jvmCollectionKeys(r,verify)
{
	const keys=[];
	assert.equal(r.test,"e1007d554fa57bb87e35ada938e95e24938ecbdb4dcf5b5d2c3dc49e74ca703f");hash(r.comparison);
	assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const o of Object.values(r.originals))
	{hash(o.report);hash(o.tap);}
	assert.deepEqual(r.routes.map(row=>row.path),paths);assert.notEqual(r.routes[0].archive,r.routes[1].archive);
	for(const row of r.routes)
	{
		for(const k of ["archive","pom","receipt","source","binding","model","runtime","manifest"]) hash(row[k]);
		assert.deepEqual(Object.keys(row.callers).sort(),hosts);
		for(const host of hosts)
		{
			const c=row.callers[host];assert.equal(c.source,sources[host]);hash(c.signatures);hash(c.documentation);
			assert.deepEqual(Object.keys(c.classes).sort(),["Packet","Primitives","Single"]);Object.values(c.classes).forEach(hash);
			assert.ok(c.checks>100000 && c.calls>4000 && c.rejected>=30 && c.checkpoints>250 && c.compilerRejections===8);
			assert.deepEqual(c.fields,shapes);verify?.(c);for(const s of shapes)keys.push([host,s,row.path,"field"].join("/"));
		}
	}
	return keys;
}
