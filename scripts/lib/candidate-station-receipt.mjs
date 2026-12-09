/** Compare cold and relocated downstream results to the two actual producer uploads. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {recordFieldLanes} from "./candidate-host-record-inputs.mjs";
import {stationHash as hash,stationLanes} from "./candidate-station-fields.mjs";
import {stationOrigin,stationSpec} from "./candidate-station-originals.mjs";
const pinned={
	php:{id:16336755101,bytes:205658813,digest:"sha256:f8407e3c97a7b8e8c40a6af36c7201eb2a6381b08bb27b01b995284969664139",
		comparison:"400d2ede4b936561723b3a78fa70f3f20c82134abe704789d385706ca5cce97f",
		ordinary:"879bc6f193007df55adc1fcc1a73ba50853f420f3d387b3b9686b6fef890a0fb",reviewed:"0e34e70ede1dac7fa0eaa23a95f8862e8a44228f26dea393ec541de9362b7b57"},
	ruby:{id:16334119820,bytes:200468547,digest:"sha256:91f268897cd60f1e51e445761640bd29f128650567adca862b38ba16755428d2",
		comparison:"796425cc723be064cf8571554140eb64c25a080d57071e07ef0021457287dce5",
		ordinary:"7dcb19917a1977ace91e600f1213c8ce320ee4e99c274f5169c23a52fcd8116e",reviewed:"fd48be352d1cfa207c491380ecf60216933fd6e2a7deab91f42976e6e218fecc"}
};
export function stationReceiptKeys(r){
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted,r.log],[1,"installed-station-host-fields",corpusCandidate,stationSpec.verifier,
		{...stationOrigin,attempt:1},"d6033f86e9de590f25ffaa12bf814ea21208835a48f452642e505e42a0be2d73"]);
	assert.deepEqual(Object.keys(r.records).sort(),["php","ruby"]);assert.deepEqual(r.comparison,{php:pinned.php.comparison,ruby:pinned.ruby.comparison});
	const keys=[];
	for(const [lane,s] of Object.entries(stationLanes)){
		const {upload,comparison,originals,facts,fresh}=r.records[lane],p=pinned[lane],routes=["ordinary","reviewed"];
		assert.deepEqual(upload,{id:p.id,bytes:p.bytes,digest:p.digest});assert.equal(comparison,p.comparison);
		assert.deepEqual(originals.map(t=>t.pass),["first","second"]);assert.deepEqual(originals[0].routes,originals[1].routes);
		for(const obj of [facts,fresh,originals[0].routes])assert.deepEqual(Object.keys(obj).sort(),routes);
		for(const t of originals)assert.match(t.tap,/^[0-9a-f]{64}$/u);
		for(const route of routes){
			const f=facts[route],v=fresh[route],o=originals[0].routes[route];assert.equal(hash(o),p[route]);
			assert.deepEqual(f.sites,{record:"lean:Station.Panel",members:[s.fields[0],s.fields.at(-1)],type:"host:meter.Box",declaration:"lean:Station."+s.method,position:"field"});
			assert.equal(f.archive.path,"archives/"+s.file);assert.equal(f.review,route==="reviewed"?recordFieldLanes[lane].review:null);
			assert.deepEqual([o.receipt,o.archive],[f.receipt,f.archive.sha256]);assert.match(v.client,/^[0-9a-f]{64}$/u);
			assert.deepEqual(v,{client:v.client,interpreter:r.tools[lane],receipt:o.receipt,archive:o.archive,installedFiles:f.files,cold:s.output,moved:s.output});
			// Reconstruct the producer observation so no field, client, or interpreter can be substituted in the fresh record.
			assert.equal(hash({route,facts:f,client:v.client,interpreter:v.interpreter,first:v.cold,second:v.moved,
				installedFiles:v.installedFiles,sourceRemoved:true,producerRemoved:true,previousInstallAbsent:true}),o.install);
			keys.push([s.host,"host-object",route==="ordinary"?"ordinary-source":"reviewed-ir","field"].join("/"));
		}
		assert.notEqual(facts.ordinary.receipt,facts.reviewed.receipt);
	}
	return keys;
}
