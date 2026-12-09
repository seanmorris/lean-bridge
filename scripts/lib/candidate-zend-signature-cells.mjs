/** Count signature cases, not the number of times a browser launched or an installation was repeated. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {optionalParameterReview} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {dependentFinReviewedIr} from "../../tests/helpers/managed-dependent-fin.mjs";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {composerDeclarations,composerSignatures} from "./candidate-composer-signatures.mjs";
import {zendSignaturePins,zendSignatureSettings,zendSignatureHost as host} from "./candidate-zend-signatures.mjs";
import {zendProducerFor} from "./candidate-zend-signature-origin.mjs";
import {checkZendSignatureClient} from "./candidate-zend-signature-replay.mjs";

const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const shapes={defaults:["optional-parameter"],dependent:["dependent"],specializations:["generic","implicit","instance"]};
const fixture=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
export function zendSignatureKeys(r,expected,producer=zendProducerFor(expected)){
	const id=r.suite,pins=zendSignaturePins[id],settings=zendSignatureSettings(id)[host],{run,job,verifier}=producer,keys=[],groups={};
	assert.equal(id,expected);assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-php-wasm-signatures",corpusCandidate,verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[run,job,1]);hex(r.log);
	const client=id==="specializations"?"specialization-consumers/php-wasm.php":composerSignatures[id].client;
	const bound=(id==="dependent"?"candidate-php-signatures/":"candidate-zend-signatures/")+id+".php";
	const inputs={client:{[host]:fixture(client)},bounds:{[host]:fixture(bound)}};
	const review={defaults:optionalParameterReview,dependent:dependentFinReviewedIr,specializations:reviewedNativeSpecializationIr}[id]();assert.equal(hash(review),pins.reviewSha);
	const contract=id==="dependent"?liveRefinements:composerDeclarations(id,review);
	const roleKeys=["api","component","runtime"],uploads=[],originals=new Set(),receipts=new Set(),componentZips=new Set();
	assert.deepEqual(Object.keys(r.routes).sort(),routes);assert.deepEqual(Object.keys(r.hosted.uploads).sort(),routes);
	for(const route of routes){
		const a=r.hosted.uploads[route];pos(a.id);pos(a.bytes);assert.ok(a.bytes<=128*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);uploads.push(a.id);
		const {group:g,packages,trials}=r.routes[route],p=packages.zend;groups[route]=hash(g);
		assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources),g.bounds],[route,corpusCandidate,verifier,pins.sources,{[host]:sha256(inputs.bounds[host])}]);
		assert.equal(g.sources["tests/fixtures/"+client],sha256(inputs.client[host]));assert.equal(g.sources["verifier:"+bound],sha256(inputs.bounds[host]));
		assert.deepEqual(p.tools,g.tools);assert.deepEqual(p.drivers,phpWasmDriverHashes);assert.equal(p.runtime,g.tools.runtime);assert.match(g.tools.node,/^v22\./u);
		for(const h of [g.tools.nodeSha,g.tools.chromium,g.tools.lock,p.api,p.component,p.loader,p.runtime,p.fileSet])hex(h);
		assert.deepEqual(p.coordinates,{api:settings.composer,component:settings.npm,runtime:{name:"@lean-bridge/php-wasm-copied-runtime",version:"0.0.0-copied1."+p.loader}});
		assert.deepEqual([...p.declarations].sort(),review.declarations.map(d=>d.id).sort());
		for(const obj of [p.archives,p.locks,p.coordinates])assert.deepEqual(Object.keys(obj).sort(),roleKeys);
		for(const k of roleKeys){hex(p.archives[k]);assert.match(p.locks[k],k==="api"?/^[a-f0-9]{40}$/u:/^sha512-[A-Za-z0-9+/]{86}==$/u);}
		const libs=Object.keys(p.libs).sort();assert.equal(libs.length,2);assert.match(libs[0],/^liblean_bridge_php_wasm_copied_[a-f0-9]{20}\.so$/u);
		for(const lib of Object.values(p.libs)){hex(lib.sha256);pos(lib.bytes);}
		assert.deepEqual(Object.keys(trials).sort(),["first","second"]);const pair=[];
		for(const pass of ["first","second"]){
			const t=trials[pass],rel=t.release;assert.deepEqual([t.route,t.pass,Object.keys(t.clients),rel.sourceTree],[route,pass,[host],pins.trees[route]]);
			for(const h of [rel.binding,rel.model,rel.receipt])hex(h);assert.ok(libs[1].startsWith("php8.4-lb_")&&libs[1].endsWith("_"+rel.binding.slice(0,16)+".so"));
			if(id==="defaults"){assert.equal(rel.contract.fields,contract);assert.deepEqual(Object.keys(rel.contract.records).sort(),["artifacts.json","binding-ir.json","generated.lean","metadata.json","model.json","php-wasm-component.json"]);Object.values(rel.contract.records).forEach(hex);assert.equal(rel.contract.records["model.json"],rel.model);}
			else assert.deepEqual(rel.contract,contract);
			assert.deepEqual(Object.keys(rel.archives).sort(),roleKeys);for(const k of roleKeys){const a=rel.archives[k];pos(a.bytes);assert.equal(a.sha256,p.archives[k]);assert.match(a.path,/^packages\/php-wasm\/archives\/[a-z0-9._+-]+\.(?:zip|tgz)$/u);}
			receipts.add(rel.receipt);componentZips.add(p.archives.component);const obs=checkZendSignatureClient(id,inputs,t.clients[host],p.archives);
			const original=hash(t);originals.add(original);pair.push({original,semantic:hash({release:rel,observations:{[host]:obs}})});
		}
		assert.deepEqual(g.trials,pair);assert.equal(pair[0].semantic,pair[1].semantic);
		for(const s of shapes[id])keys.push([host,s,route,"signature"].join("/"));
	}
	assert.deepEqual([new Set(uploads).size,originals.size,receipts.size,componentZips.size],[2,4,2,2]);assert.equal(r.comparison,hash(groups));return keys;
}
const accepted={
	defaults:["zendDefaultsSignature","0fc35197d21266c73c59a082fdb060e3cb7e810c865692608175934a99591900"],
	dependent:["zendDependentSignature","ecbd91d3c8c071d729cdcd9f781a2b8724a1f8e67ea65375504e2080d2f76079"],
	specializations:["zendFiniteSignatures","10a794d90473e622b94ad11a9c93c22fc2d4bfd4a37ec440e4e0c903a872f23e"]
};
export function addZendSignatureCells(exact,ledger,read){
	const additions=new Map();
	for(const [id,[key,pinned]] of Object.entries(accepted)){
		const p=ledger[key];if(!p)continue;assert.equal(ledger.candidate,corpusCandidate);
		const name="zend-"+id,b=read(name),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),pinned);assert.equal(p.sha256,pinned);
		assert.deepEqual([p.comparison,p.hosted,p.log],[r.comparison,r.hosted,r.log]);pos(p.voComment);
		for(const k of zendSignatureKeys(r,id)){assert.ok(!exact.has(k)&&!additions.has(k),k);additions.set(k,{evidence:name,voComment:p.voComment});}
	}
	for(const [k,v] of additions)exact.set(k,v);return additions.size;
}
