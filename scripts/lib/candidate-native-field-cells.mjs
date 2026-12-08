/** @file Count only public copied fields and independently installed full/output-only checked-record witnesses. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { nestedCheckedRecordNativeCounts as counts } from "../../tests/helpers/nested-checked-record-native-fixture.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { nativeFieldOrigin as lane,nativeFieldSteps } from "./candidate-native-field-origin.mjs";

const hosts=["c","cpp"],paths=["ordinary-source","reviewed-ir"],hash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
const shapes=[...Object.values(primitiveFields),"array","record"];
const full=["checked-record/parameter","checked-record/result","checked-record/field","fin/field","proof/field"];
const positive=n=>Number.isSafeInteger(n) && n>0;
/**
 * A copied field can overlap the native oracle, never an unrelated claim.
 * For a checked package, retain either successful mode but credit a route once both agree.
 *
 * @param exact - Current qualified matrix cells.
 * @param ledger - Pinned release records.
 * @param read - Original compact receipts.
 */
export function addNativeFieldCells(exact,ledger,read)
{
	const pending=new Map(),seen=new Set(),nested=new Map();
	const put=(id,suite,vo)=>{
		const prior=exact.get(id);if(prior)
		{
			assert.ok(suite==="native-collections" && prior.evidence==="native-oracle-corpus" && ["bool","string","int","nat","array"].includes(id.split("/")[1]),id);return;
		}
		assert.ok(!pending.has(id),id);pending.set(id,{evidence: suite,voComment: vo});
	};
	for(const [suite,pin] of Object.entries(ledger.nativeFieldCorpus??{}))
	{
		assert.ok(Object.hasOwn(nativeFieldSteps,suite));const raw=read(suite),r=JSON.parse(raw),h=r.hosted;
		assert.equal(sha256(raw),pin.sha256);assert.ok(positive(pin.voComment));hash(r.log);
		assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.suite,r.verifier],[1,"installed-native-fields",corpusCandidate,corpusCandidate,suite,lane.verifier]);
		assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[lane.run,lane.job,1,pin.upload,pin.digest]);
		assert.ok(positive(h.upload) && !seen.has(h.upload) && positive(h.bytes) && h.bytes<=256*1024**2);seen.add(h.upload);
		assert.ok(["success","failure"].includes(h.conclusion));assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
		if(suite==="native-collections")
		{
			assert.equal(r.test,"9ee9f02940989b9d4965bdd511c06929015c4e9ef6310b56966202f09cd45ffa");hash(r.comparison);
			assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const o of Object.values(r.originals))
			{hash(o.report);hash(o.tap);}
			assert.deepEqual(r.rows.map(v=>[v.path,v.profile]),paths.flatMap(p=>hosts.map(k=>[p,k])));const archives=new Set();
			for(const row of r.rows)
			{
				const {profile,path,archive,executed: e}=row;assert.equal(archive.path,"archives/collections-1.0.0-"+profile+".tar.gz");assert.ok(positive(archive.bytes));hash(archive.sha256);archives.add(archive.sha256);
				for(const k of ["header","manifest","files","runtime","sourceTree","binding","model","receipt","dependency","caller"]) hash(row[k]);
				assert.equal(row.caller,profile==="c" ? "c7ba23d9f56436a5260cf9ba88fa1a0b1d61e49f98bc6c5ce0b9d34701f8a44d" : "8f523b2b15f16de2b3650a68ca48bd30e8eac4f1addf7302fae3822fbec3f8c8");
				assert.ok(e.checks>50000 && e.calls>2400 && e.rejected>=10);assert.equal(e.loadedLibraries.length,profile==="c" ? 6 : 4);
				assert.deepEqual(row.fields,shapes);for(const s of shapes) put([profile,s,path,"field"].join("/"),suite,pin.voComment);
			}
			assert.equal(archives.size,4);
		}
		else
		{
			const [,route,mode]=/^native-nested-(ordinary|reviewed)-(full|result-only)$/u.exec(suite),f=r.facts;
			assert.equal(r.test,"0c5b7ea2908debf382c5b23d31d3d47012ad97dfed69fb29dd1b18da0367911a");
			for(const k of ["report","verification","tap"]) hash(r[k]);
			assert.deepEqual([f.route,f.mode,f.producerCommit,f.profiles,f.floor,f.maxLoad,f.runtime],[route,mode,corpusCandidate,hosts,"2.38",12,{platform: "linux",arch: "x64",glibc: "2.39"}]);
			assert.deepEqual(r.controls,{recordControls: route==="ordinary" ? 31 : 33,reportControls: 34,resourceControls: 5,modelControls: 4,packageControls: 2});
			assert.equal(f.executions,4);assert.equal(f.initialExecutions,2);assert.deepEqual(f.packages.map(p=>p.profile),hosts);
			assert.deepEqual(Object.keys(r.callers).sort(),hosts);for(const k of ["bindingIrSha256","modelSha256","receiptSha256"]) hash(r.build[k]);
			for(const [i,host] of hosts.entries())
			{
				const c=r.callers[host],p=f.packages[i],a=p.artifact;assert.deepEqual(f.counts[host],counts[host][mode]);
				assert.equal(a.path,"archives/nestedcheckedrecords-1.0.0-"+host+".tar.gz");assert.equal(r.build.archives[a.path],a.sha256);hash(a.sha256);
				for(const k of ["source","header","executable","runtime"]) hash(c[k]);hash(p.receiptSha256);hash(p.packageFileSetSha256);
				assert.deepEqual(c.positions,mode==="full" ? full : ["checked-record/result"]);
			}
			nested.set(route+"/"+mode,{r,suite,vo: pin.voComment});
		}
	}
	for(const [i,route] of ["ordinary","reviewed"].entries())
	{
		const main=nested.get(route+"/full"),output=nested.get(route+"/result-only");if(!main || !output) continue;
		assert.notEqual(main.r.build.receiptSha256,output.r.build.receiptSha256);
		for(const h of hosts) for(const pair of main.r.callers[h].positions)
		{
			const [shape,p]=pair.split("/");put([h,shape,paths[i],p].join("/"),main.suite,main.vo);
		}
	}
	for(const [k,v] of pending) exact.set(k,v);return pending.size;
}
