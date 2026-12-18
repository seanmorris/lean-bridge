/** @file Ensure real host-field public programs, both import orders, sealed loader checks and every actual provider remain mandatory. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {stockPerlPairCallers,stockPerlPairObserver} from "../scripts/lib/stock-perl-pair-installs.mjs";
import {perlPairContracts} from "../scripts/lib/stock-perl-pair.mjs";
import {originalPerlPair,originalPairReplaySpec} from "../scripts/lib/perl-pair-original.mjs";
import {canonicalJson} from "../src/capsule/node.mjs";
test("original replay authority requires every actual accepted row hash in its source-specific chronological position",()=>{
	const old=originalPerlPair(),events=old.installs.map(x=>x.loc+" independently reinstalled and verified "+sha256(canonicalJson(x)));events.push("Verified independent CPAN Gauge field receipt "+sha256(canonicalJson(old)));assert.equal(originalPairReplaySpec.checkOrder(events).comparison,sha256(canonicalJson(old)));for(const rows of [events.slice(1),events.toReversed(),[...events,events[0]],events.map((r,i)=>i===3?r.replace(/[a-f0-9]{64}$/u,"0".repeat(64)):r)])assert.throws(()=>originalPairReplaySpec.checkOrder(rows));
});
test("all original public bodies and observation-only source bytes are pinned independently of runtime output",()=>{
 const callers=stockPerlPairCallers(),c=perlPairContracts();assert.deepEqual(Object.keys(callers),["installed.pl","failures.pl","installed-origin.pl","ObservePackages.pm"]);for(const name of ["installed.pl","failures.pl"])assert.equal(callers[name],c.sourceFiles["tests/fixtures/perl-host-record/"+name]);assert.equal(callers["installed-origin.pl"],c.sourceFiles["verifier:installed-origin.pl"]);assert.equal(callers["ObservePackages.pm"],stockPerlPairObserver);const source=readFileSync(new URL("./fixtures/candidate-perl-pair/ObservePackages.pm",import.meta.url));assert.equal(sha256(source),stockPerlPairObserver);assert.ok(source.toString().includes("END {"));assert.ok(source.toString().includes("/proc/self/exe"));assert.ok(source.toString().includes("/proc/self/maps"));
});
test("stock execution requires strict complete-process stderr, both original import orders, physical relocation and three source-specific trace chains",()=>{
 const program=readFileSync(new URL("../scripts/lib/stock-perl-pair-program.mjs",import.meta.url),"utf8"),parent=readFileSync(new URL("../scripts/reinstall-perl-pair.mjs",import.meta.url),"utf8");assert.ok(program.includes('assert.equal(r.stderr,"")'));assert.ok(program.includes('for(const order of pairOrders)for(const client of ["installed.pl","failures.pl"])'));assert.ok(program.includes('"installed-origin.pl",client,...order'));assert.ok(program.includes('checkProofPerlTrace({manifest: p.manifest,installation,trace,files,identity: interpreter.identity,mode,pairLoader: p.loader})'));assert.ok(program.includes('await assert.rejects(lstat(app),{code: "ENOENT"})'));assert.ok(program.includes('assert.deepEqual(before,after)'));assert.ok(program.includes('assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files)'));assert.ok(parent.includes('join(out+".parts",abi+".json")'));assert.ok(parent.includes('checkStockPerlPairReceipt(installed,opened.primary,opened.peer,product,route)'));
});
