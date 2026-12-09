/** Native PHP only: four directly exercised object positions and six effect/delivery signatures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {phpWorkerSources} from "./candidate-php-worker-contract.mjs";
import {phpWorkerInstall,phpWorkerLane} from "./candidate-php-worker-replay.mjs";
const hex=x=>assert.match(x,/^[a-f0-9]{64}$/u),hash=x=>sha256(canonicalJson(x)),routes=["ordinary","reviewed"];
export function phpWorkerKeys(r){
	const {scope,hosted,comparison,log,...c}=r;
	assert.deepEqual([scope,c.schemaVersion,c.candidate,c.verifier,hosted.run,hosted.job,hosted.attempt],["installed-composer-workers",1,corpusCandidate,phpWorkerLane.verifier,phpWorkerLane.run,phpWorkerLane.job,1]);hex(log);
	assert.equal(comparison,hash(c));assert.deepEqual(c.pins,phpWorkerSources(p=>readFileSync(new URL("../../"+p,import.meta.url))));
	const keys=["control",...["first","second"].flatMap(p=>routes.map(v=>p+"-"+v))];
	assert.deepEqual(Object.keys(hosted.uploads).sort(),keys.sort());
	assert.equal(new Set(Object.values(hosted.uploads).map(x=>x.upload)).size,5);
	for(const [k,x] of Object.entries(hosted.uploads)){assert.match(x.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(x.upload)&&x.upload>0&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=(k==="control"?16:165)*2**20);}
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);assert.deepEqual(c.trials[0].runs,c.trials[1].runs);
	for(const t of c.trials){
		hex(t.tap);assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.runs).sort(),routes);
		for(const route of routes){
			const p=t.packs[route],x=t.runs[route];phpWorkerInstall(x,p,c.tools.php,x.deps[2][2]);
			for(const f of ["receipt","tree","review","elaboration","runtime","component","fileSet"])hex(p[f]);
			assert.equal(p.archive.path,"archives/lean-bridge-workshop-1.0.0-linux-x86_64.zip");assert.ok(p.archive.bytes>0);hex(p.archive.sha256);
			assert.ok(Object.hasOwn(p.libraries,"liblb_php_host_"+p.component+".so"));assert.ok(Object.hasOwn(p.libraries,"liblb_php_host_domain_"+p.runtime+".so"));Object.values(p.libraries).forEach(hex);
			for(const s of ["read","checked","relay","openCursor"])assert.equal(p.sites[s].id,"lean:Workshop."+s);
			assert.deepEqual([p.sites.read.mode,p.sites.read.effect,p.sites.checked.effect,p.sites.checked.errors,p.sites.either.errors,p.sites.relay.mode,p.sites.openCursor.mode,p.sites.openCursor.protocol.next],
				["value","IO","EIO",["error:EIO.Workshop.checked"],[],"promise","async-iterator","Workshop.pull"]);
		}
		for(const f of ["tree","receipt","elaboration"])assert.notEqual(t.packs.ordinary[f],t.packs.reviewed[f]);assert.equal(t.packs.ordinary.review,t.packs.reviewed.review);
	}
	return ["ordinary-source","reviewed-ir"].flatMap(route=>[
		...["parameter","result","callback-parameter","callback-result"].map(pos=>"php-native/host-object/"+route+"/"+pos),
		...["io","eio","declared-error","task","cancellation","async-iterator"].map(shape=>"php-native/"+shape+"/"+route+"/signature")
	]);
}
export function addPhpWorkerCells(exact,ledger,read){
	const p=ledger.phpWorkers;if(!p)return 0;const name="php-workers",b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));
	assert.equal(p.sha256,"a20e90490b67180c781f89b124e9a720699beb67f1410fc61c28aeaee05d6671");assert.equal(sha256(b),p.sha256);
	assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);assert.deepEqual([p.log,p.hosted,p.comparison],[r.log,r.hosted,r.comparison]);
	const keys=phpWorkerKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence:name,voComment:p.voComment});return keys.length;
}
