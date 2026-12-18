/** @file Verify repaired Perl ownership coverage and reject forged compiler comparisons. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativePerlNewPositions} from "../scripts/lib/candidate-native-perl-pair-cells.mjs";
import {qualifyPerlOwnerInstalls} from "../scripts/lib/repaired-perl-owned-inventory.mjs";
import {perlOwnerReference} from "../scripts/lib/repaired-perl-owned-records.mjs";
const ref=await perlOwnerReference(),load=async n=>JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-owned-record-"+n+".json",import.meta.url)));
const [control,first,second,installs]=await Promise.all(["control","first","second","installs"].map(load));
const previous=new Set(["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(k=>"perl/resource/"+r+"/"+k)));
const qualify=(a=first,b=second,i=installs,e=previous)=>qualifyPerlOwnerInstalls(ref,control,[a,b],i,e);
test("both compiler trials and fresh CPAN applications qualify exactly twenty new direct Perl positions",()=>{
	const ids=qualify();assert.equal(ids.length,20);assert.deepEqual(ids,nativePerlNewPositions("perl").filter(k=>!previous.has(k)));
	assert.ok(!ids.some(k=>k.includes("/resource/")&&k.includes("/callback-")));
	assert.throws(()=>qualify(first,second,installs,new Set([...previous,ids[0]])));
});
test("rehashing an altered compiler comparison cannot excuse shared build paths, a corrupt runtime, or a missing compiler trial",()=>{
	for(const edit of [
		t=>t.captures[0].author=first.captures[0].author
		, t=>t.captures[0].packs.runtime.archive.sha256="0".repeat(64)

		, t=>t.producer.routes[1].archives=1
		, t=>delete t.sites.rows[2].clients.perl.xs.images["5.38.2-unthreaded"]
		, t=>t.captures[2].cpan=t.captures[2].native
		, t=>t.authors["reviewed-full"].review=null
		, t=>t.hosted.upload=first.hosted.upload]){
		const bad=structuredClone(second);edit(bad);const remaining={...bad};delete remaining.hosted;delete remaining.comparison;bad.comparison=sha256(canonicalJson(remaining));assert.throws(()=>qualify(first,bad));
		}
	assert.throws(()=>qualify(first,first));assert.throws(()=>qualify(first,second,control));
});
