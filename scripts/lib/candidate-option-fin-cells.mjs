/** @file Require both directions before qualifying a Fin callback result on Python, Ruby and Rust. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {addLanguageFinCells} from "./candidate-language-fin-cells.mjs";
import {checkLanguageFinTrace} from "./candidate-language-fin-replay.mjs";

const suite="option-fin",hash=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const sources={
	python: ["f01b24fbe4911410a028759f58e719b1caeeb65eb151273f972dd9436bac7b16","c8f707d2f6459d5ec382fe7a76b0e36d26849329b20768bf0e56f553993a9f4b"]
	, ruby: ["caab942771fd780ed335e7d8b0df3a012d9bfb751356c46dd3ca54078e47505c","ee7896c0fb48a644d5ec7e66bbbbe4681c8b74480a201436c35006610e141639"]
	, rust: ["dfdeea336d8dc48a11d6440bbffc47489e343c8c7d5ca2670639365246ad3813","6a20c1d014833d9069c746349006b057e9d38288a5223f45096e9d308f8fe6e1"]
};
/**
 * The leased result comes from the earlier accepted package; an optional bounded reply comes from
 * the host in this one. Neither establishes a bare host-produced Fin return.
 *
 * @param exact - Already verified position map.
 * @param ledger - Full immutable candidate ledger.
 * @param read - Named receipt bytes.
 */
export function addOptionFinCells(exact,ledger,read)
{
	const pin=ledger.optionFin;if(!pin) return 0;
	assert.equal(addLanguageFinCells(new Map(),ledger,read),12);assert.equal(pin.parent,ledger.languageFin.sha256);
	const parent=JSON.parse(read("language-fin")),raw=read(suite),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	const lane=finReplayLane(suite),contract=lane.contract(lane.review());
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier],["installed-"+suite,1,corpusCandidate,lane.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion],[lane.run,lane.job,1,"success"]);assert.deepEqual(r.hosted.uploads,pin.uploads);
	const uploads={"ordinary": {"bytes": 154203088,"digest": "sha256:b190aff51aa3b5478221d5f92d1eebbaa65adb086d101b570ea4f9ae6af8a3c3","id": 16200069134},"reviewed": {"bytes": 154241175,"digest": "sha256:2831700024dac2a5c257d057cc86fc5b17e8c108dbbf8d5c4f37f0e57d79b64a","id": 16199812555}};assert.deepEqual(r.hosted.uploads,uploads);
	assert.equal(r.log,"d4fc0e6f73cedae8fb59dbf6d0374f148db153ad2c4af2b79812f32118282fb3");assert.deepEqual(r.routes.map(x=>x.comparison),["1698ff8a2a012906626061aec4eae89fc362a37277fc114fb493f9a78139c905","ecf20e9b062be91437d81ca68f088fa1f46f466b049973713e198b69987c0fd2"]);
	const pre=read("language-fin-option-preflight");assert.equal(sha256(pre),"7e0c44d120a4431851f0499f5fc76bd1029e78740c21ffc8f00991fa07bc7ef9");const compiler=JSON.parse(pre);
	assert.equal(compiler.review,lane.reviewSha);assert.deepEqual(r.routes.map(x=>x.route),["ordinary","reviewed"]);
	const keys=[],archives=new Set();
	for(const [i,row] of r.routes.entries())
	{
		const earlier=parent.routes[i],checked=compiler.routes[i];
		assert.deepEqual([row.route,row.sourceTree,row.binding,row.sourceSet,row.contract],[checked.route,checked.sourceTree,checked.binding,lane.sourceSet,contract]);
		assert.equal(row.sourceTree,lane.trees[row.route]);assert.deepEqual(row.tools,earlier.tools);
		assert.notEqual(row.receipt,earlier.receipt);assert.notEqual(row.sourceTree,earlier.sourceTree);assert.notEqual(row.binding,earlier.binding);
		for(const k of ["receipt","model","binding","runtime"]) hash(row[k]);
		hash(row.vendor.lock);hash(row.vendor.archive);assert.ok(row.vendor.packages>0 && row.vendor.files>row.vendor.packages);
		for(const g of [row.packages,row.runs]) assert.deepEqual(Object.keys(g).sort(),Object.keys(sources).sort());
		for(const [host,[source,bounds]] of Object.entries(sources))
		{
			const pkg=row.packages[host];assert.equal(pkg.target,finLanguages[host].target);
			for(const k of ["model","binding","runtime","sourceTree","contract"]) assert.deepEqual(pkg[k],row[k]);
			for(const k of ["archive","inner","files"]) hash(pkg[k]);assert.notEqual(pkg.archive,earlier.packages[host].archive);archives.add(pkg.archive);
			const expected={archive: pkg.archive,inner: pkg.inner,registry: row.vendor.archive,source,bounds};
			if(host==="python")
			{
				assert.equal(row.runs.python.length,2);assert.notEqual(row.runs.python[0].interpreter,row.runs.python[1].interpreter);
				for(const [n,version] of ["3.11.18","3.12.16"].entries()) checkLanguageFinTrace(host,row.runs.python[n],{...expected,version},suite);
			}
			else checkLanguageFinTrace(host,row.runs[host],expected,suite);
			keys.push([host,"fin",row.route==="ordinary"?"ordinary-source":"reviewed-ir","callback-result"].join("/"));
		}
	}
	assert.equal(archives.size,6);assert.equal(new Set(keys).size,6);
	assert.deepEqual(r.routes[0].vendor,r.routes[1].vendor);assert.notEqual(r.routes[0].receipt,r.routes[1].receipt);
	for(const k of keys) assert.ok(!exact.has(k),k);for(const k of keys) exact.set(k,{evidence: suite,voComment: pin.voComment});return keys.length;
}
