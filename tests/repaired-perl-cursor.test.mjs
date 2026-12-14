/** @file Preserve the actual original Perl leased-iterator contract and prevent compiler-only evidence from granting installed cases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {dialsRoutes,checkDialsTicket,dialsSites,perlDialsReviewSha} from "../scripts/lib/candidate-dials.mjs";
import {perlCursorTrees} from "../scripts/lib/candidate-perl-immediate.mjs";
import {originalPerlCursor,originalCursorReplaySpec,perlCursorAuthority} from "../scripts/lib/perl-cursor-original.mjs";
import {perlCursorContracts,perlCursorContractsHash} from "../scripts/lib/stock-perl-cursor.mjs";
import {perlCursorCodeTree,perlCursorSourceRecipe} from "../scripts/lib/repaired-perl-cursor.mjs";
const hash=v=>sha256(canonicalJson(v));
test("both full Perl iterator contracts retain their real source, native metadata, archives and four ABI variants",()=>{
	const old=originalPerlCursor(),c=perlCursorContracts();assert.equal(hash(old),perlCursorAuthority);assert.equal(hash(c),perlCursorContractsHash);assert.deepEqual(c.sourceFiles,old.sourceFiles);assert.deepEqual(c.facts,old.facts);for(const route of dialsRoutes)
	{
		const pin=c.metadata[route],fact=c.facts[route];assert.deepEqual([fact.tree,pin.api,pin.evidence,pin.receipt],[perlCursorTrees[route],perlDialsReviewSha,fact.elaboration,fact.receipt]);assert.equal(fact.sites.length,4);assert.deepEqual(fact.packs.Runtime,c.facts["ordinary-source"].packs.Runtime);for(const role of ["Runtime","Dials"])assert.equal(fact.packs[role].variants.length,4);for(const h of Object.values(pin))assert.match(h,/^[a-f0-9]{64}$/u);
	}assert.notEqual(c.facts["ordinary-source"].packs.Dials.archive,c.facts["reviewed-ir"].packs.Dials.archive);
});
test("the independent original review includes all four protocols and the leased Ticket step-error payload",()=>{
	const raw=readFileSync(new URL("./fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),perlDialsReviewSha);checkDialsTicket(review);assert.equal(dialsSites(review,"cpan").length,4);const bad=structuredClone(review);bad.declarations=bad.declarations.filter(d=>d.source.declaration!=="TicketPulls.tickets");assert.throws(()=>dialsSites(bad,"cpan"));
});
test("both unchanged original public callers retain finalization, scalar/EOF distinction, typed failures and recovery",()=>{
	const c=perlCursorContracts();for(const [path,key]of [["native-immediate-cursor/consumer.pl","tests/fixtures/native-immediate-cursor/consumer.pl"],["candidate-perl-immediate/observations.pl","verifier:observations.pl"]])assert.equal(sha256(readFileSync(new URL("./fixtures/"+path,import.meta.url))),c.sourceFiles[key]);const old=originalPerlCursor();assert.equal(old.installs.length,32);assert.deepEqual(old.behavior.modes,{fork: "fork passed\n",iterate: "iterate passed\n",shutdown: "shutdown passed\n"});assert.deepEqual(old.behavior.observation.ticket,["LeanBridge::Dials::StepError::tickets","TicketPulls.nextTicket",1,1,83,1]);assert.deepEqual(old.behavior.observation.units,[[null],[null],[],[]]);assert.deepEqual(old.behavior.observation.recovered,[0,1]);
});
test("independent original replay authentication binds every actual ordered install hash before the exact terminal receipt",()=>{
	const old=originalPerlCursor(),events=old.installs.map(x=>x.loc+" independently reinstalled CPAN cursors "+hash(x));events.push("Verified independent CPAN cursor receipt "+perlCursorAuthority);assert.deepEqual(originalCursorReplaySpec.checkOrder(events),{series: {},comparison: perlCursorAuthority});for(const bad of [events.slice(1),[events[0],...events],events.toReversed(),[...events.slice(0,-1),"Verified independent CPAN cursor receipt "+"0".repeat(64)]])assert.throws(()=>originalCursorReplaySpec.checkOrder(bad));
});
test("producer forwards actual Lake snapshots, selects four real Perl commands and preserves diagnostic packages before cleanup",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-perl-cursor.mjs",import.meta.url),"utf8"),workflow=readFileSync(new URL("../.github/workflows/repaired-perl-cursor.yml",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"raw-data.json"),base)')<source.indexOf('const opened=await openStockPerlCursor'));assert.ok(source.includes('join(dir,"failure-handoff")'));assert.ok(source.includes('join(dir,"retention-error.json")'));assert.ok(source.includes('assert.equal(roots.size,8)'));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);assert.match(workflow,/CANDIDATE: f3376a057d6bef9e0a88ea157d7e21c4245dfcf9/u);for(const h of [perlCursorCodeTree,perlCursorSourceRecipe])assert.match(h,/^[a-f0-9]{64}$/u);
});
