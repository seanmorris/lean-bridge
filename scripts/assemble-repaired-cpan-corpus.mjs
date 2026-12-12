/** @file Assemble the independent CPAN install controls or the complete repaired three-suite qualification. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkFreshCpanInstall,compareRepairedCpanDeliveries} from "./lib/repaired-cpan-deliveries.mjs";
import {perlCorpusReceipts,perlCorpusObservations} from "./lib/successor-perl-observations.mjs";
import {repairedCpanOwnershipCases} from "./lib/repaired-cpan-ownership.mjs";
const [mode,dir,out,...extra]=process.argv.slice(2);assert.ok(["--controls","--repair"].includes(mode)&&dir&&out&&!extra.length);
const prior=s=>readFile(new URL("../docs/evidence/successor-c601940/"+s+"-hosted.json",import.meta.url));
const read=async f=>{const raw=await readFile(join(dir,f+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));return r;};
let result;
if(mode==="--controls")
{
	const controls=[];
	for(const [file,suite,route,c,m] of [
		["callables-prebuilt","perl-callables","ordinary-source","5.36.3-threaded","prebuilt-only"]
		, ["callables-xs","perl-callables","reviewed-ir","5.36.3-unthreaded","build-xs"]
		, ["structured-xs","perl-structured-callables","ordinary-source","5.38.2-threaded","build-xs"]
		, ["collections-xs","perl-collections","reviewed-ir","5.38.2-unthreaded","build-xs"]
	]){
		const raw=await prior(suite),previous=JSON.parse(raw),r=await read(file),row=previous.rows.find(v=>v.path===route);
		const [pin,upload]=perlCorpusReceipts[suite];assert.equal(sha256(raw),pin);perlCorpusObservations(suite,previous);
		assert.deepEqual([r.scope,r.parent,r.upload,r.suite,r.route],["historical-stock-cpan-control",pin,upload,suite,route]);
		checkFreshCpanInstall(suite,previous.caller,row,row.installs.findIndex(h=>h.configuration===c&&h.mode===m),r.local);
		controls.push(r);
	}
	assert.equal(new Set(controls.map(c=>c.local.host)).size,4);result={scope: "independent-cpan-historical-controls",controls};
}
else
{
	const suites={},positions=new Set(),logs=new Set(),uploads=new Set(),jobs=new Set();
	for(const suite of Object.keys(perlCorpusReceipts))
	{
		const r=await read(suite),facts=compareRepairedCpanDeliveries(suite,await prior(suite),r);
		assert.deepEqual([r.positions,r.deliveries],[facts.positions,facts.deliveries]);assert.equal(r.hosted.conclusion,"success");
		suites[suite]=r;logs.add(r.log);uploads.add(r.hosted.upload);jobs.add(r.hosted.run+"/"+r.hosted.job);for(const p of r.positions)positions.add(p);
		if(suite==="perl-callables")
		{
			const ids=repairedCpanOwnershipCases(await readFile(new URL("../docs/evidence/successor-c601940/direct-callable-sites.json",import.meta.url)),r);
			assert.deepEqual(r.directPositions,ids);for(const p of ids)
			{assert.ok(!positions.has(p));positions.add(p);}
		}
	}
	assert.deepEqual([positions.size,logs.size,uploads.size,jobs.size],[260,1,3,1]);
	result={scope: "reinstalled-three-suite-cpan-corpus",suites,positions: [...positions].sort()};
}
const bytes=canonicalJson(result);await writeFile(out,bytes,{flag: "wx"});console.log(result.scope+": "+sha256(bytes));
