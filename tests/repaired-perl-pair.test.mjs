/** @file Preserve Perl's real three-package host-record contract, not copied fields or a worker-profile substitute. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostPublicHash} from "../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {perlPairFieldKeys} from "../scripts/lib/candidate-perl-pair-cells.mjs";
import {perlPairReview,perlPairTrees,perlPairBindings} from "../scripts/lib/candidate-perl-pair-project.mjs";
import {perlPairSites} from "../scripts/lib/candidate-perl-pair-archives.mjs";
import {pairRoutes} from "../scripts/lib/candidate-perl-pair-replay.mjs";
import {pairOrders,pairRoles} from "../scripts/lib/candidate-perl-pair-client.mjs";
import {perlPairContracts,perlPairContractsHash,perlPairAuthority} from "../scripts/lib/stock-perl-pair.mjs";
import {perlPairCodeTree,perlPairSourceRecipe,perlPairRefusalPins,perlPairOpenedPins,checkPerlPairRefusal} from "../scripts/lib/repaired-perl-pair.mjs";
const raw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/perl-pair-fields.json",import.meta.url)),old=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
test("all original host-field identities belong to Gauge, reviewed Gauge and the independently compiled Inspector with one runtime",()=>{
	const c=perlPairContracts();assert.equal(sha256(raw),perlPairAuthority);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(perlPairFieldKeys(old),["ordinary-source","reviewed-ir"].map(r=>"perl/host-object/"+r+"/field"));assert.equal(hash(c),perlPairContractsHash);assert.deepEqual(c.sourceFiles,old.sourceFiles);assert.deepEqual(c.history,old.history);assert.deepEqual(c.facts,old.facts);for(const route of pairRoutes)
	{
		const p=c.metadata[route],f=c.facts[route];assert.equal(f.tree,perlPairTrees[route]);assert.equal(f.binding,perlPairBindings[route]);assert.deepEqual([p.api,p.evidence,p.receipt],[f.ir,f.elaboration,f.receipt]);for(const h of [p.data,p.component,p.configuration,p.snapshot,p.resolution,perlPairOpenedPins[route]])assert.match(h,/^[a-f0-9]{64}$/u);assert.deepEqual(f.packs.runtime,c.facts.peer.packs.runtime);
	}assert.equal(new Set(pairRoutes.map(r=>c.facts[r].packs.component.archive)).size,3);
});
test("the independently reviewed host fields preserve weak canonical identity, field order and distinct borrow/lease ownership",()=>{
	const review=perlPairReview(readFileSync(new URL("./fixtures/candidate-perl-pair/Gauge.binding-ir.json",import.meta.url))),site=perlPairSites(review,false);assert.deepEqual(site,{record: "lean:Gauge.Pair",fields: ["lead","spare"],member: "host:meter.Box",operation: "lean:Gauge.flip",position: "field"});assert.equal(review.declarations.length,5);assert.equal(hostPublicHash(review),perlPairBindings["reviewed-ir"]);const bad=structuredClone(review);bad.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();assert.equal(hash(bad),perlPairRefusalPins.review);assert.notEqual(hostPublicHash(bad),hostPublicHash(review));assert.throws(()=>perlPairSites(bad,false));assert.notEqual(perlPairRefusalPins.tree,perlPairTrees["reviewed-ir"]);assert.notEqual(perlPairRefusalPins.snapshot,perlPairContracts().metadata["reviewed-ir"].snapshot);
});
test("the unchanged callers preserve object and exception identity, rollback, cross-package final owners and both import orders",()=>{
	const c=perlPairContracts();for(const name of ["installed.pl","failures.pl"])assert.equal(sha256(readFileSync(new URL("./fixtures/perl-host-record/"+name,import.meta.url))),c.sourceFiles["tests/fixtures/perl-host-record/"+name]);assert.equal(sha256(readFileSync(new URL("./fixtures/candidate-perl-pair/installed-origin.pl",import.meta.url))),c.sourceFiles["verifier:installed-origin.pl"]);assert.deepEqual(pairRoles,["Runtime","Gauge","Inspector"]);assert.deepEqual(pairOrders,[["Gauge","Inspector"],["Inspector","Gauge"]]);assert.equal(old.installs.length,32);assert.deepEqual(old.behavior.map(r=>[r.client,r.order]),pairOrders.flatMap(order=>["installed.pl","failures.pl"].map(client=>[client,order])));for(const row of old.behavior)assert.equal(row.source,c.sourceFiles["tests/fixtures/perl-host-record/"+row.client]);
});
test("the producer forwards actual Lake captures, selects all four real Perl ABIs and retains complete diagnostic metadata before validation",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-perl-pair.mjs",import.meta.url),"utf8"),workflow=readFileSync(new URL("../.github/workflows/repaired-perl-pair.yml",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"raw-data.json"),base)')<source.indexOf('const opened=await openStockPerlPair'));assert.ok(source.includes('join(dir,"failure.json")'));assert.ok(source.includes('checkPerlPairRefusal(refusal,roots)'));assert.ok(source.includes('assert.equal(roots.size,14)'));assert.ok(source.includes('await assert.rejects(lstat(outputRoot),{code: "ENOENT"})'));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,3);assert.match(workflow,/CANDIDATE: f3376a057d6bef9e0a88ea157d7e21c4245dfcf9/u);for(const h of [perlPairCodeTree,perlPairSourceRecipe])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("unexpected successful review builds retain actual packages rather than losing evidence during private cleanup",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-perl-pair.mjs",import.meta.url),"utf8");assert.ok(source.includes('unexpected=await buildCanonicalProject(options)'));assert.ok(source.includes('join(folder,"unexpected-review-build.json")'));assert.ok(source.includes('join(folder,"unexpected-review-handoff")'));assert.ok(source.indexOf('await retainPackageSetEvidence(outputRoot,handoff)')<source.indexOf('checkPerlPairRefusal(refusal,roots)'));assert.ok(source.includes('error: failure??null,noRelease}'));
});
test("the refusal-record parser rejects wrong review or stale capture, nonsemantic failures, published output and reused private roots",()=>{
	// Parser-only unit control. Actual compiler evidence requires the hosted failure, authenticated upload and full source capture.
	const record={product,route: "reviewed-ir",author: sha256("unit-source"),output: sha256("unit-output"),targets: ["cpan"],cache: {policy: "off",directory: null},...perlPairRefusalPins,error: {name: "CanonicalBuildError",code: "host-export-contract-mismatch",message: "Reviewed API differs from compiled host exports, effects, ownership, or import identity"},noRelease: true};const roots=new Set();checkPerlPairRefusal(record,roots);assert.equal(roots.size,2);assert.throws(()=>checkPerlPairRefusal(record,roots));for(const edit of [r=>{r.review="0".repeat(64);},r=>{r.snapshot=perlPairContracts().metadata["reviewed-ir"].snapshot;},r=>{r.tree=perlPairTrees["reviewed-ir"];},r=>{r.error.code="stale-lake-snapshot";},r=>{r.error=null;},r=>{r.noRelease=false;},r=>{r.output=r.author;},r=>{r.cache.policy="read-write";}])
	{const bad=structuredClone(record);edit(bad);assert.throws(()=>checkPerlPairRefusal(bad,new Set()));}
});
