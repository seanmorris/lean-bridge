/** @file The public install verdict is tied to its actual ABI, archive pair, named request and observed output. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkCpanUpload,checkFreshCpanInstall,compareRepairedCpanDeliveries} from "../scripts/lib/repaired-cpan-deliveries.mjs";
import {perlCorpusReceipts} from "../scripts/lib/successor-perl-observations.mjs";
import {perlCorpusObservations} from "../scripts/lib/successor-perl-observations.mjs";
import {repairedCpanOwnershipCases} from "../scripts/lib/repaired-cpan-ownership.mjs";
import {repairedCpanInventory} from "../scripts/lib/repaired-cpan-inventory.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
const raw=read("package-repair-f3376a0/cpan-install-controls.json"),{controls}=JSON.parse(raw);
test("the repaired matrix needs all 48 CPAN installs and four distinct ownership cases",()=>{
	const {suites,positions}=JSON.parse(read("package-repair-f3376a0/cpan-corpus-hosted.json"));
	const earlier=Object.fromEntries(Object.keys(perlCorpusReceipts).map(s=>[s,read("successor-c601940/"+s+"-hosted.json")]));
	const direct=read("successor-c601940/direct-callable-sites.json"),verify=s=>repairedCpanInventory(earlier,direct,s);
	assert.equal(positions.length,260);assert.deepEqual(verify(suites),positions);
	for(const change of [
		b=>{b["perl-collections"].fresh["reviewed-ir"].pop();}
		, b=>{b["perl-callables"].directPositions.pop();}
		, b=>{b["perl-collections"].hosted=b["perl-structured-callables"].hosted;}
		, b=>{delete b["perl-callables"];}
	]){
		const bad=structuredClone(suites);change(bad);assert.throws(()=>verify(bad));
	}
});
test("Perl callable and collection archives cannot be exchanged or taken from a retry",()=>{
	const h={run: 48982489131,job: 150658351825,attempt: 1,conclusion: "success",upload: 16622927155,bytes: 209992136,digest: "sha256:0e4e649d15d07fafc180c22633c1b6f8bc27a1b705358b5a8215eb9107ec66d4"};
	const log="bfb391e07a5ecd28a95261caf1b30a6569996f028cf782c98daed8208aed5014";
	checkCpanUpload("perl-callables",h,log);assert.throws(()=>checkCpanUpload("perl-collections",h,log));
	for(const changes of [{attempt: 2},{bytes: h.bytes-1},{conclusion: "cancelled"},{upload: h.upload+1}])
		assert.throws(()=>checkCpanUpload("perl-callables",{...h,...changes},log));
	assert.throws(()=>checkCpanUpload("perl-callables",h,h.digest.slice(7)));
});
test("incomplete or previous-release CPAN suites cannot be assembled into repaired evidence",()=>{
	const suites=Object.keys(perlCorpusReceipts),old=Object.fromEntries(suites.map(s=>[s,read("successor-c601940/"+s+"-hosted.json")]));
	const direct=read("successor-c601940/direct-callable-sites.json"),records=Object.fromEntries(suites.map(s=>[s,JSON.parse(old[s])]));
	const assemble=selection=>repairedCpanInventory(old,direct,selection);
	for(const s of suites)assert.throws(()=>assemble(Object.fromEntries(Object.entries(records).filter(([key])=>key!==s))));
	assert.throws(()=>assemble(records));assert.throws(()=>assemble({...records,"perl-extra": records[suites[0]]}));
});
test("the four Perl closure ownership positions are distinct from the 256 payload positions",()=>{
	const direct=read("successor-c601940/direct-callable-sites.json"),old=JSON.parse(direct).cases["perl-callables"],ids=new Set();
	for(const suite of Object.keys(perlCorpusReceipts))
	{const r=JSON.parse(read("successor-c601940/"+suite+"-hosted.json"));for(const id of perlCorpusObservations(suite,r))ids.add(id);}
	assert.equal(ids.size,256);for(const p of old.positions)
{assert.ok(!ids.has(p));ids.add(p);}assert.equal(ids.size,260);
	assert.throws(()=>repairedCpanOwnershipCases(direct,JSON.parse(read("successor-c601940/perl-callables-hosted.json"))));
});
test("four locally installed CPAN controls resolve the component alone and reproduce the original public result",()=>{
	assert.equal(sha256(raw),"d9593cbe0540134de44fc04a8f7f1c6e277617da902a286b9a2fda22fdcf2146");
	assert.equal(new Set(controls.map(c=>c.local.configuration)).size,4);
	for(const {suite,route,local,parent,upload} of controls)
	{
		const previous=read("successor-c601940/"+suite+"-hosted.json"),p=JSON.parse(previous),row=p.rows.find(r=>r.path===route);
		assert.deepEqual([sha256(previous),upload],[parent,perlCorpusReceipts[suite][1]]);
		const i=row.installs.findIndex(h=>h.configuration===local.configuration&&h.mode===local.mode),check=f=>checkFreshCpanInstall(suite,p.caller,row,i,f);
		check(local);
		for(const change of [
			{abi: {...local.abi,version: "0.0"}}
			, {requested: ["LeanBridge::Runtime",...local.requested]}
			, {installed: local.installed.toReversed()}
			, {archives: {...local.archives,component: local.archives.runtime}}
			, {semantic: "0".repeat(64)}
			, {operations: ["rebuilt-lean","rebuilt-lean"]}
			, {hostedInterpreter: "0".repeat(64)},{caller: "0".repeat(64)}
		])assert.throws(()=>check({...local,...change}));
		assert.throws(()=>compareRepairedCpanDeliveries(suite,previous,p),"historical controls cannot qualify a repaired release");
	}
});
