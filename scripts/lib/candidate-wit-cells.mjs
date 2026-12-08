/** @file Assign only public WIT positions from independently accepted installed suites. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { directIdentityPositions } from "./candidate-callable-identity.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { installedSuiteLanes } from "./candidate-installed-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const tests={
	"wit-compounds": "860583d729df68d3921e27d0d8f8733d8bcc2161632445d07be03570da613f52"
	, "wit-callables": "610d12b947d50c56856c37abb6e41a1da3284fcc7597430a0e484450966ee2e3"
	, "wit-structured-callables": "74ad5da9d4e392d375acbe42c11bd43a5202ca9a47c0d52fdd941f9f630fd123"
};
const routes=["ordinary-source","reviewed-ir"],digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);
const positive=n=>Number.isSafeInteger(n) && n>0;

/**
 * Keep the original two-library oracle receipt at every overlap. Validate the
 * entire selection before updating the ledger; failed and absent siblings never count.
 *
 * @param exact - Previously established candidate positions.
 * @param ledger - Candidate and per-suite receipt pins.
 * @param read - Reader for the verified compact receipts.
 */
export function addWitCorpusCells(exact,ledger,read)
{
	const lane=installedSuiteLanes.wit,pins=ledger.witCorpus??{},pending=new Map(),uploads=new Set(),expected=expectedCallableScopes(true);
	assert.ok(Object.keys(pins).every(k=>Object.hasOwn(tests,k)));
	for(const [suite,test] of Object.entries(tests))
	{
		const pin=pins[suite]; if(!pin) continue;
		const key="native-"+suite,raw=read(key),r=JSON.parse(raw),h=r.hosted,fixture=suite.slice(4),structured=fixture==="structured-callables",primitive=fixture==="callables";
		const name=structured ? "structured" : fixture;
		assert.equal(sha256(raw),pin.sha256); assert.equal(ledger.candidate,corpusCandidate);
		assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.candidate,r.run,r.job,r.verifier,r.test],[1,"installed-native-wit-corpus",suite,corpusCandidate,lane.run,lane.job,lane.verifier,test]);
		assert.deepEqual([h.upload,h.digest,h.attempt],[pin.upload,pin.digest,1]); digest(r.log); digest(r.comparison);
		assert.ok(["success","failure"].includes(h.conclusion)); assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(positive(h.bytes) && h.bytes<=lane.maxMiB*1024**2 && positive(pin.voComment) && positive(h.upload) && !uploads.has(h.upload)); uploads.add(h.upload);
		assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]); for(const o of Object.values(r.originals))
		{ digest(o.tap); digest(o.report); }
		assert.deepEqual(Object.keys(r.sources).sort(),routes); assert.deepEqual(r.rows.map(v=>v.path),routes);
		assert.equal(new Set(r.rows.map(v=>v.archive.sha256)).size,2);
		const scope=expected[fixture]; assert.deepEqual(r.positions.scope.map(s=>[s.shape,s.positions]),scope);
		assert.deepEqual(Object.keys(r.positions).sort(),primitive ? ["identity","scope"] : ["scope"]);
		const claims=[...scope];
		if(primitive)
		{
			assert.deepEqual(r.positions.identity,directIdentityPositions);
			for(const [s,p] of Object.entries(directIdentityPositions)) claims.push([s,[p.position]]);
		}
		for(const row of r.rows)
		{
			const {path,facts: f,archive}=row;
			assert.equal(row.profile,"wit-wasi"); assert.equal(archive.path,"archives/"+name+"-1.0.0-wit-wasi.tar.gz"); assert.ok(positive(archive.bytes));
			for(const h of [archive.sha256,row.receipt,row.binding,row.model,row.sourceTree,row.runtime,row.component,row.inner,f.caller,f.binary,f.compiler]) digest(h);
			assert.equal(r.sources[path],f.caller); assert.ok(positive(f.checks));
			const libs=Object.keys(f.libraries),component=libs.filter(p=>/^lib\/libcomponent_[a-f0-9]+\.so$/u.test(p)); assert.equal(component.length,1);
			assert.deepEqual(libs.sort(),[...component,...[name,name+"_wasmtime","lean_bridge_native","leanshared","wasmtime"].map(k=>"lib/lib"+k+".so")].sort());
			for(const h of Object.values(f.libraries)) digest(h);
			if(fixture==="compounds")
			{ digest(f.wasmTools); assert.ok(f.checks>30000 && positive(f.calls) && f.rejected>=80); }
			else
			{
				assert.equal(f.result.checks,f.checks); assert.ok(f.checks>=100);
				if(structured) assert.ok(f.result.shapes===8 && f.result.rejected>30 && f.result.callbacks>2000 && f.checks>10000);
			}
			for(const [shape,ps] of claims) for(const p of ps)
			{
				const id=["wit-wasi",shape,path,p].join("/"),prior=exact.get(id)??pending.get(id);
				if(!prior) pending.set(id,{evidence: key,voComment: pin.voComment});
				else if(prior.evidence==="component-oracle-shop-"+path) assert.equal(prior.alsoEvidence,"component-oracle-telemetry-"+path);
				else assert.ok(structured && prior.evidence==="native-wit-compounds" && ["option","tuple","result"].includes(shape) && ["parameter","result"].includes(p),"Unexpected overlap: "+id);
			}
		}
	}
	for(const [id,value] of pending) exact.set(id,value); return pending.size;
}
