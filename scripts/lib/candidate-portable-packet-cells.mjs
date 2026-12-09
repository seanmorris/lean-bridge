/** @file Admit only independently replayed Python/Ruby/Rust packet fields, not entire type families. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nativeAliasReviewedIr} from "../../tests/helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr} from "../../tests/helpers/c-variant-fixture.mjs";
import {portableReleaseKeys} from "./candidate-portable-dependent-cells.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {packetMemberSites,packetRejections,portablePacketHosts,portablePacketPins,portablePacketRoutes as routes} from "./candidate-portable-packet-inputs.mjs";
const verifier="589f6671038dbcc7f02097a06bbb576dbb33075a",hash=x=>sha256(canonicalJson(x)),suites=["aliases","variants"];
const passes=["first","second"],readFixture=n=>readFileSync(new URL("../../tests/fixtures/candidate-portable-packets/"+n,import.meta.url));
function api(s,h){
	const alias=s==="aliases",record=alias?"PacketView":"Nested",method=alias?"change_packet":"echo_nested";
	const fields=alias?[h==="ruby"?"count:reader":"count:Count"]:h==="ruby"?["current:reader","events:reader"]:["current:Signal",h==="rust"?"events:Vec<Signal>":"events:sequence(Signal)"];
	return hash({suite:s,host:h,record,method,fields});
}
export function portablePacketKeys(r){
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[1,"installed-portable-packet-members",corpusCandidate,verifier,48294163640,148269058009,1]);
	assert.match(r.log,/^[0-9a-f]{64}$/u);assert.deepEqual(Object.keys(r.suites).sort(),suites);
	const names=suites.flatMap(s=>[s+"-control",...passes.flatMap(p=>routes.map(a=>[s,p,a].join("-")))]);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),names.sort());
	assert.equal(new Set(Object.values(r.hosted.uploads).map(u=>u.upload)).size,10);
	for(const [k,u] of Object.entries(r.hosted.uploads)){assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k.endsWith("-control")?24:220)*2**20);assert.match(u.digest,/^sha256:[0-9a-f]{64}$/u);}
	const cells=[];for(const s of suites){
		const p=portablePacketPins[s],sr=r.suites[s],fields=packetMemberSites(s,(s==="aliases"?nativeAliasReviewedIr:cVariantReviewedIr)());
		assert.deepEqual(sr.fields,fields);const extra={},bounds={},hosts={},expectedApi={};
		const invalid=readFixture(s+"-invalid.rs");extra["verifier:"+s+"-invalid.rs"]=sha256(invalid);
		for(const [h,info] of Object.entries(portablePacketHosts)){
			const key=s+"."+info.ext,b=readFixture(key);extra["verifier:"+key]=sha256(b);
			const program=b.toString();assert.equal(program.split("__EDGE__").length,2);
			hosts[h]={...info,source:sha256(program.replace("__EDGE__",h==="python"?"False":"false"))};
			bounds[h]=sha256(program.replace("__EDGE__",h==="python"?"True":"true"));expectedApi[h]=api(s,h);
		}
		const keys=portableReleaseKeys(sr,{verifier,hosts,trees:p.trees,
			source:src=>{const orig=Object.fromEntries(Object.entries(src).filter(([k])=>!k.startsWith("verifier:")));assert.equal(hash(orig),p.author);return hash({...orig,...extra});},
			bounds:()=>bounds,distribution:h=>s+(h==="python"?"_api":"-api"),keys:(h,route)=>fields.map(f=>[h,f.shape,route,f.position].join("/")),
			trial:(t,route,pass,rel,packages)=>{const e=t.clients.rust[0].probes;assert.deepEqual([e.exit,e.source,e.sites],[101,sha256(invalid),packetRejections(s,invalid,e.errors)]);
				return portableDirectFinTrial(t,route,pass,rel,packages,{hosts,trees:p.trees,bounds,api:expectedApi,output:p.output,success:()=>s+"-packet"});}
		});cells.push(...keys);
	}
	assert.equal(cells.length,18);assert.equal(new Set(cells).size,18);return cells;
}
export function addPortablePacketFields(exact,ledger,read){
	const pin=ledger.portablePacketFields;if(!pin)return 0;const evidence="portable-packet-fields",b=read(evidence),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),"3800e7b5b264d3eacb127147b8523dadf1ae37fa2026650ed499d2c83e3f7fee");assert.equal(pin.sha256,sha256(b));
	assert.deepEqual(pin.hosted,r.hosted);assert.equal(pin.log,r.log);assert.deepEqual(pin.comparison,Object.fromEntries(suites.map(s=>[s,r.suites[s].comparison])));
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const keys=portablePacketKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence,voComment:pin.voComment});return keys.length;
}
