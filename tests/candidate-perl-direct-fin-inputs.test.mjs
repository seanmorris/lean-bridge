/** @file Refuse incomplete Fin XS fallback, borrowed source programs, and lost runtime package entries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readDirectFinScript} from "../scripts/lib/candidate-direct-fin.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {perlFinArchives,perlFinOriginal,perlFinBoundary,perlFinOutput,perlDirectFinObserved,repairedPerlFinSources} from "../scripts/lib/candidate-perl-direct-fin.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {repairedPacketSources} from "../scripts/lib/repaired-perl-packet-builds.mjs";
test("the repaired scalar CPAN inputs retain their original Lean programs and only the approved support changes",()=>{
	const old=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/perl-direct-fin.json",import.meta.url)));
	for(const r of Object.values(old.routes))
{
		const sources=repairedPacketSources(r.group.sources);assert.equal(sha256(canonicalJson(sources)),repairedPerlFinSources);
		assert.equal(sources["tests/fixtures/onboarding/native-fin/NativeFin.lean"],r.group.sources["tests/fixtures/onboarding/native-fin/NativeFin.lean"]);
		assert.equal(sources["tests/perl-fin.test.mjs"],r.group.sources["tests/perl-fin.test.mjs"]);
}
});

test("the public Perl scalar Fin caller and boundary client are pinned separately",()=>{
	const text=readFileSync("tests/perl-fin.test.mjs","utf8");
	assert.equal(sha256(readDirectFinScript("perl",text,perlFinOriginal)),perlFinOriginal);
	assert.equal(sha256(readFileSync("tests/fixtures/candidate-direct-fin/bounds.pl")),perlFinBoundary);
	assert.throws(()=>readDirectFinScript("perl",text.replace("Fin 0 rejects zero","Fin 0 accepts zero"),perlFinOriginal));
});
test("retain the exact component and runtime; preserve four ABIs, two install modes and a real relocated result",()=>{
	const packages=["runtime","component"].map((role,i)=>({target: "cpan",role,artifacts: [{sha256: String(i).repeat(64)}]})),archives=perlFinArchives(packages);
	assert.deepEqual(archives,{runtime: packages[0].artifacts[0],component: packages[1].artifacts[0]});
	assert.throws(()=>perlFinArchives([packages[1],packages[1]]));assert.throws(()=>perlFinArchives(packages.slice(1)));
	const installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({
		configuration,mode,caller: perlFinOriginal,probe: perlFinBoundary,checks: 2024
		, cold: [perlFinOutput,portableFinOutput]
		, relocated: [perlFinOutput,portableFinOutput]
		, traces: Object.fromEntries(Object.entries(archives).map(([k,v])=>[k,{archive: v.sha256,operation: mode==="build-xs"?"generated-xs-only":"prebuilt-xs"}]))})));
	const client={component: archives.component.sha256,runtime: archives.runtime.sha256,installs};assert.equal(perlDirectFinObserved("perl",client).observations.length,8);
	const single={...client,installs: installs.slice(0,2)};assert.throws(()=>perlDirectFinObserved("perl",single));
	assert.equal(perlDirectFinObserved("perl",single,[perlProofConfigs[0]]).observations.length,2);
	for(const configs of [[],["unknown-abi"],[perlProofConfigs[0],perlProofConfigs[0]]])assert.throws(()=>perlDirectFinObserved("perl",single,configs));
	for(const edit of [c=>{c.installs.pop();},c=>{c.installs[1]=c.installs[0];},c=>{c.installs[3].relocated.pop();},c=>{c.installs[7].traces.runtime.operation="prebuilt-xs";},c=>{c.runtime=c.component;},c=>{c.installs[2].probe=perlFinOriginal;}])
	{const changed=structuredClone(client);edit(changed);assert.throws(()=>perlDirectFinObserved("perl",changed));}
});
