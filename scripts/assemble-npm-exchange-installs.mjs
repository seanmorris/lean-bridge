/** @file Assemble distinct named-release observations without turning earlier controls into repaired evidence. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkExchangeInstallReceipt,exchangeParents} from "./lib/repaired-npm-exchange-controls.mjs";
import {compareRepairedExchanges} from "./lib/repaired-npm-exchange-deliveries.mjs";
const [mode,folder,output,...rest]=process.argv.slice(2),control=mode==="--controls";assert.ok((control||mode==="--repair")&&folder&&output&&!rest.length);
const suites={},uploads=new Set(),jobs=new Set(),runs=new Set(),logs=new Set(),positions=[];
for(const [suite,pin] of Object.entries(exchangeParents))
{
	const raw=await readFile(join(folder,suite+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));assert.equal(r.suite,suite);
	const parent=await readFile(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-exchange-hosted.json",import.meta.url));assert.equal(sha256(parent),pin);
	if(control)
	{
		const old=JSON.parse(parent);
		assert.deepEqual([r.scope,r.product,r.parent,r.upload],["historical-named-npm-exchange-control",old.candidate,pin,old.hosted.upload]);uploads.add(r.upload);
		assert.deepEqual(Object.keys(r.rows).sort(),Object.keys(old.named.rows).sort());
		for(const [route,clients] of Object.entries(old.named.rows))
		{
			assert.deepEqual(Object.keys(r.rows[route]).sort(),Object.keys(clients).sort());
			for(const [name,v] of Object.entries(clients))checkExchangeInstallReceipt(v,r.rows[route][name]);
		}
	}
	else
	{
		assert.deepEqual(compareRepairedExchanges(parent,r),r.deliveries);uploads.add(r.hosted.upload);jobs.add(r.hosted.job);runs.add(r.hosted.run);logs.add(r.log);positions.push(...r.positions);
	}
	suites[suite]=r;
}
assert.equal(uploads.size,3);if(!control)assert.deepEqual([jobs.size,runs.size,logs.size,positions.length,new Set(positions).size],[1,1,1,120,120]);
const raw=canonicalJson({scope: control?"historical-npm-exchange-installs":"reinstalled-repaired-npm-exchanges",suites,...control?{}:{positions: positions.sort()}});
await writeFile(output,raw,{flag: "wx"});console.log((control?"Historical npm exchange controls":"Reinstalled npm exchange positions: "+positions.length)+"; SHA256 "+sha256(raw));
