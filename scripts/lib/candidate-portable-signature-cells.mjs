/** @file Admit only the finite Lean signatures exercised by three installed portable hosts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {specializationShapes} from "./candidate-specialization.mjs";
import {portableSignatureVerifier,signaturePortableSources} from "./candidate-portable-specialization-replay.mjs";
import {portableSignatureCounts,portableSignatureOutput,portableSignatureSourceSet,portableSignatureTrees} from "./candidate-specialization-portable.mjs";

const name="portable-specializations",paths=["ordinary-source","reviewed-ir"],hosts=Object.keys(portableSignatureCounts);
const suffix={python: "-py3-none-manylinux_2_38_x86_64.whl",ruby: "-x86_64-linux.gem",rust: ".crate"};
const digest=x=>assert.match(x,/^[a-f0-9]{64}$/u),hash=x=>sha256(canonicalJson(x));
/**
 * Tie every coordinate to a real archive, both installation locations and the independent Lean definitions.
 *
 * @param exact - Already admitted coordinates.
 * @param ledger - Pinned receipts.
 * @param read - Compact receipt reader.
 */
export function addPortableSignatureCells(exact,ledger,read)
{
	const pin=ledger.portableSpecializations;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw),npm=read("npm-specializations");
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.equal(sha256(npm),ledger.npmSpecializations.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[corpusCandidate,corpusCandidate,portableSignatureVerifier,"installed-"+name,1]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.conclusion],[48178908106,147876255207,1,"success"]);
	assert.deepEqual(h.uploads,pin.uploads);assert.deepEqual(Object.keys(h.uploads),paths);
	assert.deepEqual(paths.map(p=>h.uploads[p].id),[16224324951,16224739605]);for(const a of Object.values(h.uploads))
	{assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes) && a.bytes>0 && a.bytes<=205*1024**2);}
	assert.equal(r.log,"6b851a6307eeb733dfa90c4a7a460bc5608feebd456e54fda536479ed60804cd");
	assert.deepEqual(r.routes.map(x=>x.route),paths);assert.deepEqual(r.routes.map(x=>x.comparison),["229fd21fdc7fa75944a0e89941fadc6d890dd5d1ae0ad85aa53deeaaf6cb6bca","bb50a0cf991e6bd7ae0ca57e06e221121ca5a27ffcc3a4595e270b9efc3b78ff"]);
	const keys=[],archives=new Set(),donor=JSON.parse(npm);for(const x of r.routes)
	{
		const route=x.route;assert.deepEqual(x.unavailable,[]);assert.equal(x.sourceTree,portableSignatureTrees[route]);assert.equal(hash(x.sources),portableSignatureSourceSet);
		assert.deepEqual(x.contract,donor.rows.find(s=>s.route===route).contract);assert.deepEqual(Object.keys(x.rows),hosts);assert.equal(x.archives.length,3);
		for(const k of ["model","binding","receipt"])digest(x[k]);assert.match(x.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(x.tools.rustc,/^rustc 1\.90\.0 /u);assert.match(x.tools.cargo,/^cargo 1\.90\.0 /u);
		for(const host of hosts)
		{
			const row=x.rows[host],a=x.archives.find(v=>v.path==="archives/specialized-1.0.0"+suffix[host]);assert.ok(a && a.bytes>0);
			assert.equal(a.sha256,row.archive);archives.add(a.sha256);for(const k of ["archive","inner","inventory","runtime","observation"])digest(row[k]);
			const {runs}=row;assert.equal(runs.length,host==="python"?2:1);assert.equal(hash(host==="python"?runs:runs[0]),row.observation);
			if(host==="python")
			{
				assert.deepEqual(runs.map(v=>[v.version,v.inner,v.requires,v.resolvedOffline,v.dependency]),["3.11.18","3.12.16"].map(v=>[v,row.inner,[],true,null]));
				assert.notEqual(runs[0].interpreter,runs[1].interpreter);
			}
			for(const t of runs)
			{
				assert.deepEqual([t.archive,t.source,t.bounds],[row.archive,x.sources[signaturePortableSources.client(host)],x.sources[signaturePortableSources.boundary(host)]]);
				assert.deepEqual(t.observations,[false,true].map(relocated=>({relocated,outputs: ["specialization-ok:"+portableSignatureCounts[host]+"\n",portableSignatureOutput]})));
				if(host==="rust")
				{
					assert.equal(t.sourceRemoved,true);assert.equal(t.registry,row.vendor.archive);digest(t.lock);digest(t.executables.consumer);digest(t.executables.bounds);assert.notEqual(t.executables.consumer,t.executables.bounds);
					const probe=ns=>sha256("use specialized as api;\nfn main() { "+ns.map(n=>"let _ = api::"+n+";").join(" ")+" }\n");
					assert.deepEqual(t.probes,{accepted: probe(["echo_word","choose_word","first_text_word","double_word"]),refused: Object.fromEntries(["echo","choose","first","duplicate"].map(n=>[n,probe([n])])),recovery: true});
				}
				else digest(t.interpreter);
			}
			for(const shape of specializationShapes)keys.push([host,shape,route,"signature"].join("/"));
		}
	}
	assert.equal(archives.size,6);const [a,b]=r.routes;assert.deepEqual(a.tools,b.tools);assert.deepEqual(a.rows.rust.vendor,b.rows.rust.vendor);
	for(const k of ["sourceTree","model","receipt"])assert.notEqual(a[k],b[k]);assert.equal(new Set(keys).size,18);assert.ok(keys.every(k=>!exact.has(k)));
	for(const key of keys)exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}
