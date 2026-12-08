/** @file Accept installed Composer and WIT copied fields only once per author route. */
import assert from "node:assert/strict";
import { sha256,canonicalJson } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { installedFieldLane,componentFieldHosts } from "./candidate-installed-fields-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const fields=[...Object.values(primitiveFields),"array","record"],paths=["ordinary-source","reviewed-ir"];
const phpSources=[
	{strict: "1cc2c8ee22e06aaf612ce358a01807fc1389421df7b6d1f5e8d28d1505c6079b",weak: "4160013575e317e91b8407a0671fa398a2008c5b447119f01ec53d5ef3a3a223"}
	, {strict: "7ed87321060561723ea4190808dc64e17517b02575f2fbd4486264a2a783e17d",weak: "9b84dd9d04f27eadcb2b0429376d4155dc7f3e0f99ca644218dce1b32862109e"}
];
const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;
/**
 * Reject a wrong host, substituted caller, incomplete route or unknown overlap without partially crediting it.
 *
 * @param exact - Previously accepted coordinates.
 * @param ledger - Pinned source, uploads and VO acceptances.
 * @param read - Compact receipt reader.
 */
export function addComponentFieldCells(exact,ledger,read)
{
	const pending=new Map(),seen=new Set();for(const [suite,pin] of Object.entries(ledger.componentFieldCorpus??{}))
	{
		const bytes=read(suite),r=JSON.parse(bytes),host=r.host,lane=installedFieldLane(host),php=host==="php-native";
		assert.ok(Object.hasOwn(componentFieldHosts,host));assert.equal(componentFieldHosts[host],suite);
		assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),pin.sha256);assert.ok(positive(pin.voComment));
		assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.verifier],[1,"installed-component-record-fields",corpusCandidate,corpusCandidate,lane.verifier]);
		const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest,h.conclusion],[lane.run,lane.jobs[host],1,pin.upload,pin.digest,"success"]);
		assert.ok(!seen.has(h.upload) && positive(h.upload) && positive(h.bytes) && h.bytes<=256*1024**2);seen.add(h.upload);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.equal(r.test,php ? "a8fe84c51b1a31221ddf83ea21d99bf0f5c6754aa6221264305e91125d03bb44" : "90e11c7b077ebca00a81ccb2e8b45d793a0eb09b897bc86521cfb20289ecd040");
		assert.equal(sha256(canonicalJson(r.sourceInputs)),php ? "3f3809656c6738f43e71eb1c8b69f8bc6ebe88b7113411b0c6c611fed9af1d2c" : "7f172125a8af114456ed0711531211b16e96a017d00deb3a2cbc5ba5b438afbb");
		hash(r.log);hash(r.comparison);assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const p of Object.values(r.originals))
		{hash(p.report);hash(p.tap);}
		assert.deepEqual(r.routes.map(v=>v.path),paths);assert.notEqual(r.routes[0].receipt,r.routes[1].receipt);assert.notEqual(r.routes[0].archive.sha256,r.routes[1].archive.sha256);
		for(const [i,v] of r.routes.entries())
		{
			const f=v.facts;assert.deepEqual(f.fields,fields);assert.equal(v.archive.path,php ? "archives/lean-bridge-collections-api-1.0.0-linux-x86_64.zip" : "archives/collections-1.0.0-wit-wasi.tar.gz");assert.ok(positive(v.archive.bytes));
			for(const digest of [v.model,v.receipt,v.runtime,v.sourceTree,v.archive.sha256,php ? v.bindingIr : v.binding,php ? f.inner : v.inner]) hash(digest);
			if(php)
			{
				assert.deepEqual(f.sources,phpSources[i]);assert.deepEqual(Object.keys(f.counts).sort(),["strict","weak"]);for(const count of Object.values(f.counts)) assert.ok(count>100000);
				for(const key of ["faults","host","request","tool"]) hash(f[key]);assert.match(f.php,/^8\./u);assert.match(f.composer,/^Composer version 2\./u);
			}
			else
			{
				assert.equal(v.profile,host);hash(v.component);assert.equal(f.caller,"e73dbff8ecc5e0f378a7776266d479ee50ebc75524b62c5c0cef65909722f452");
				assert.ok(f.checks>100000 && f.calls>2500 && f.rejected>=70);for(const k of ["binary","compiler","wasmTools"]) hash(f[k]);assert.equal(Object.keys(f.libraries).length,6);for(const digest of Object.values(f.libraries)) hash(digest);
			}
			for(const shape of fields)
			{
				const id=[host,shape,v.path,"field"].join("/"),prior=exact.get(id);
				if(prior)
				{assert.equal(prior.evidence,"component-oracle-shop-"+v.path,id);assert.ok(["array","bool","nat","int","string"].includes(shape));}
				else
				{assert.ok(!pending.has(id));pending.set(id,{evidence: suite,voComment: pin.voComment});}
			}
		}
	}
	for(const [id,info] of pending) exact.set(id,info);return pending.size;
}
