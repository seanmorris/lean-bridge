/** @file An installed PHP recursive field does not establish another author route or position. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addZendEnvelopeCells,zendEnvelopeKeys} from "../../scripts/lib/candidate-zend-envelope-cells.mjs";
const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
const json=id=>JSON.parse(read(id));
const routes=["ordinary-source","reviewed-ir"],keys=routes.map(r=>"php-wasm/recursive/"+r+"/field");

test("only the two recursive PHP-Wasm field positions survive the installed receipt checks",()=>{
	const ledger=json("ledger"),replay=json("zend-envelope"),originals=Object.fromEntries(routes.map(r=>[r,json("zend-envelope-install-"+r)]));
	const exact=new Map();assert.equal(addZendEnvelopeCells(exact,{},()=>assert.fail("no proposal")),0);
	assert.equal(addZendEnvelopeCells(exact,ledger,read),2);assert.deepEqual([...exact.keys()],keys);
	const conflict=new Map([[keys[1],"prior"]]);assert.throws(()=>addZendEnvelopeCells(conflict,ledger,read));assert.deepEqual([...conflict],[[keys[1],"prior"]]);
	for(const mutate of [
		r=>{r.scope="local-php-wasm-recursive-field-replay";}
		, r=>{r.origin.upload++;}
		, r=>{r.independentExecutions--;}
		, r=>{r.routes["ordinary-source"].sites[0].member="count";}
		, r=>{r.routes["reviewed-ir"].review=null;}
		, r=>{r.routes["reviewed-ir"].wasm=r.routes["ordinary-source"].wasm;}
		, (r,q)=>{q["ordinary-source"].runs.pop();}
		, (r,q)=>{q["reviewed-ir"].npm.direct["php-wasm"]="0.1.0";}
		, (r,q)=>{delete q["ordinary-source"].composer.packages["brick/math"];}
		, (r,q)=>{q["ordinary-source"].npm.packages["@lean-bridge/php-wasm-copied-runtime"].archive=q["ordinary-source"].archives.component;}
		, r=>{r.summary=r.routes["ordinary-source"].installed;}
	]){
		const r=structuredClone(replay),q=structuredClone(originals);mutate(r,q);assert.throws(()=>zendEnvelopeKeys(r,q));
	}
	const stale=structuredClone(ledger);stale.zendRecursiveEnvelope.voComment++;assert.throws(()=>addZendEnvelopeCells(new Map(),stale,read));
	assert.throws(()=>addZendEnvelopeCells(new Map(),ledger,id=>id==="zend-envelope-install-reviewed-ir"?read("zend-envelope-install-ordinary-source"):read(id)));
});
