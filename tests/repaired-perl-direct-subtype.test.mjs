/** @file Keep the original twelve-export StructuralSubtypes contract distinct from checked callbacks and compiler-only coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {structuralSubtypeReview} from "./helpers/structural-subtype-installed-fixture.mjs";
import {directSubtypeKeys} from "../scripts/lib/candidate-direct-subtype-receipts.mjs";
import {adaptSubtypeCaller,checkSubtypePair,directOutput,directSite,subtypePins} from "../scripts/lib/candidate-direct-subtype.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {perlSubtypeObserved,perlSubtypePins} from "../scripts/lib/candidate-perl-direct-subtype.mjs";
import {repairedPacketSources} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {perlDirectSubtypeContracts,perlDirectSubtypeContractHash,perlDirectSubtypeAuthority,perlDirectSubtypeReview,perlDirectSubtypeOpenedPins} from "../scripts/lib/stock-perl-direct-subtype.mjs";
import {perlDirectSubtypeRepairedFiles,perlDirectSubtypeCodeTree,perlDirectSubtypeRoutes} from "../scripts/lib/repaired-perl-direct-subtype.mjs";
import {perlDirectSubtypeCallers,perlDirectSubtypeObserver} from "../scripts/lib/stock-perl-direct-subtype-installs.mjs";
const raw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/perl-direct-subtype.json",import.meta.url)),old=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
test("the compact identities derive from the independently accepted original CPAN packages and every original ABI/mode observation",()=>{
	assert.equal(sha256(raw),perlDirectSubtypeAuthority);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(directSubtypeKeys(old,"perl"),perlDirectSubtypeRoutes.map(r=>"perl/subtype/"+r+"/parameter"));const contracts=perlDirectSubtypeContracts();assert.equal(hash(contracts),perlDirectSubtypeContractHash);for(const route of perlDirectSubtypeRoutes)
	{
		const ref=old.records[route],pin=contracts.releases[route];assert.deepEqual(contracts.sources,ref.group.sources);assert.equal(hash(contracts.sources),perlSubtypePins.sources);assert.deepEqual([pin.tree,pin.model,pin.binding,pin.receipt,pin.archives,pin.nativeRuntime,pin.perlRuntime],[ref.release.sourceTree,ref.release.model,ref.release.binding,ref.release.receipt,ref.release.archives,ref.packages.runtime.runtime,ref.packages.runtime.bindingRuntime]);assert.deepEqual(pin.manifests,Object.fromEntries(["component","runtime"].map(r=>[r,ref.packages[r].manifest])));for(const h of [pin.data,pin.component,pin.configuration,perlDirectSubtypeOpenedPins[route]])assert.match(h,/^[a-f0-9]{64}$/u);
	}assert.notEqual(contracts.releases["ordinary-source"].model,contracts.releases["reviewed-ir"].model);assert.deepEqual(perlDirectSubtypeRoutes.map(r=>contracts.releases[r].schema),[2,3]);
});
test("the restored independent review retains twelve exports, the direct constructor, alias normalization, wide Fin and specialization",()=>{
	const review=perlDirectSubtypeReview();assert.equal(hash(review),subtypePins.review);assert.deepEqual(review,structuralSubtypeReview());assert.equal(review.declarations.length,12);assert.deepEqual(review.declarations.find(d=>d.source.declaration==="StructuralSubtypes.scalar").source.extensions["lean-lang.org/refinements"],directSite);assert.ok(canonicalJson(review).includes("StructuralSubtypes.normalizePositive"));assert.ok(canonicalJson(review).includes("184467440737095516170"));assert.ok(review.declarations.some(d=>d.source.declaration==="StructuralSubtypes.generic"));assert.ok(!review.declarations.some(d=>d.source.declaration.startsWith("CallbackSubtypes.")));for(const edit of [r=>{r.declarations.pop();},r=>{r.declarations.find(d=>d.source.declaration==="StructuralSubtypes.scalar").source.extensions["lean-lang.org/refinements"].parameters[0].constructor="StructuralSubtypes.normalizePositive";},r=>{r.declarations.find(d=>d.name==="aliasPair").source.extensions["lean-lang.org/refinements"]={};}])
	{const bad=structuredClone(review),before=hash(bad);edit(bad);assert.notEqual(hash(bad),before);assert.notEqual(reviewedContractDifference(review,bad),null);}
});
test("both original public programs stay byte-identical apart from the original reviewed parameter labels",()=>{
	const caller=readFileSync(new URL("./fixtures/structural-subtype-consumers/perl.pl",import.meta.url)),boundary=readFileSync(new URL("./fixtures/candidate-direct-subtype/boundary.pl",import.meta.url)),inputs={client: {perl: caller},bounds: {perl: boundary}};for(const route of perlDirectSubtypeRoutes)
	{
		const r=old.records[route],source=sha256(adaptSubtypeCaller(caller,route)),probe=sha256(adaptSubtypeCaller(boundary,route));for(const client of [r.originals.first,r.originals.second,r.fresh])
		{perlSubtypeObserved("perl",client,inputs,route);assert.deepEqual(client.installs.map(i=>[i.configuration,i.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));for(const row of client.installs)
			{assert.deepEqual([row.caller,row.probe],[source,probe]);assert.equal(checkSubtypePair(row.cold.map((v,i)=>[v,row.relocated[i]])),4119);assert.equal(row.cold[1],directOutput);}}
	}assert.ok(directOutput.startsWith(((1n<<130n)+7n).toString()+"\n"));
});
test("repaired inputs permit only the measured C-family helper change and preserve the full immutable compiler inventory",()=>{
	const original=perlDirectSubtypeContracts().sources,changed=repairedPacketSources(original);assert.equal(hash(changed),perlDirectSubtypeRepairedFiles);assert.equal(Object.keys(changed).length,Object.keys(original).length+1);for(const [name,sha] of Object.entries(original))if(name!=="tests/helpers/copied-fixture-install.mjs")assert.equal(changed[name],sha);assert.match(perlDirectSubtypeCodeTree,/^[a-f0-9]{64}$/u);assert.notEqual(changed["tests/helpers/copied-fixture-install.mjs"],original["tests/helpers/copied-fixture-install.mjs"]);
});
test("the scoped producer compiles only on the fresh hosted checkout and preserves actual data if acceptance fails",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-perl-direct-subtype.mjs",import.meta.url),"utf8"),workflow=readFileSync(new URL("../.github/workflows/repaired-perl-direct-subtype.yml",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('const opened=await openStockPerlDirectSubtype'));assert.ok(source.includes('join(dir,"failure.json")'));assert.ok(source.includes('assert.equal(roots.size,8)'));assert.match(workflow,/CANDIDATE: f3376a057d6bef9e0a88ea157d7e21c4245dfcf9/u);assert.match(workflow,/ci\/vo1224-repaired-perl-direct-subtype/u);assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);
});
test("provider observation preserves the original unless-caller main entry point and cannot replace public execution with require",()=>{
	const observer=readFileSync(new URL("./fixtures/candidate-perl-direct-subtype/ObserveProviders.pm",import.meta.url)),caller=readFileSync(new URL("./fixtures/structural-subtype-consumers/perl.pl",import.meta.url),"utf8"),program=readFileSync(new URL("../scripts/lib/stock-perl-direct-subtype-program.mjs",import.meta.url),"utf8");assert.equal(sha256(observer),perlDirectSubtypeObserver);assert.ok(caller.includes("unless (caller)"));assert.ok(observer.toString().includes("END {"));assert.doesNotMatch(observer.toString(),/require\s*\(?abs_path/u);assert.ok(program.includes('"-MObserveProviders="'));assert.ok(program.includes('assert.equal(r.stderr,"")'));assert.ok(program.includes("checkSubtypePair(values.map"));for(const route of perlDirectSubtypeRoutes)
	{
		const pins=perlDirectSubtypeCallers(route),row=old.records[route].originals.first.installs[0];assert.deepEqual([pins.original,pins.boundary,pins.observer],[row.caller,row.probe,perlDirectSubtypeObserver]);
	}
});
