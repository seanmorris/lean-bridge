/** @file Check both module load orders for the installed Perl worker pair. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {renderPerlIOBuild} from "../src/backends/perl/sync-io.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {perlPairSealedEntry,observePairPerlTrace} from "../scripts/lib/candidate-perl-worker-seal.mjs";
import {checkPerlPairClient,runPerlPairClients,pairRoles} from "../scripts/lib/candidate-perl-pair-client.mjs";
import {checkPerlWorkerSealOracle} from "./helpers/candidate-perl-worker-seal-oracle.mjs";

const get=p=>execFileSync("git",["show",corpusCandidate+":"+p]),xs="b".repeat(64),marker="__LEAN_BRIDGE_OWNED_XS_SHA256__";
test("Gauge and Inspector accept exactly the loader substitution the frozen CPAN installer actually performs",async()=>{
	for(const role of ["Gauge","Inspector"])
{
		const mod="LeanBridge::"+role,path="LeanBridge/"+role+".pm",lib="liblbc_perl_"+sha256(mod)+".so";
		const loader=Buffer.from("my $xs='"+marker+"';\n"),installed=Buffer.from("my $xs='"+xs+"';\n");
		const manifest={module: mod,hostImports: {profile: "native-perl-host-v1"},files: {["lib/"+path]: sha256(loader),"prebuilt/xs": xs},prebuilt: [{path: "prebuilt/xs"}]};
		await checkPerlWorkerSealOracle({
			manifest
			, loader
			, seal: perlPairSealedEntry
			, platform: get("src/backends/perl/Platform.pm")
			, installer: renderPerlIOBuild(get("src/backends/perl/Build.pm").toString(),mod,lib,false,null,true)});
		const entries={[path]: {sha256: sha256(installed)},["auto/LeanBridge/"+role+"/"+role+".so"]: {sha256: xs}};
		const receipt={operation: "prebuilt-xs",outputSha256: xs};
		assert.equal(observePairPerlTrace(manifest,receipt,entries,"",loader).files[0].sha256,sha256(installed));
		for(const change of [m=>m.module="LeanBridge::Workshop",m=>m.hostImports.profile="native-perl-task-v1",m=>m.hostImports.resourceLedger={id: "wrong"},m=>m.ownedValues={} ])
{
			const m=structuredClone(manifest);change(m);assert.throws(()=>perlPairSealedEntry(m,loader,xs));
}
		entries[path].sha256=sha256(loader);assert.throws(()=>observePairPerlTrace(manifest,receipt,entries,"",loader));
}
});
test("pair measurements bind both unmodified callers, both import orders and six live files to the installed tree",async()=>{
	const arch="x86_64-linux",loaded={},files={};
	for(const r of pairRoles)for(const p of ["LeanBridge/"+r+".pm","auto/LeanBridge/"+r+"/"+r+".so"])
{loaded[p]=sha256(p);files["lib/perl5/"+arch+"/"+p]={sha256: loaded[p]};}
	const clients=Object.fromEntries(["installed.pl","failures.pl"].map(c=>[c,get("tests/fixtures/perl-host-record/"+c)]));
	const messages={"installed.pl": "record identity, Math::BigInt copy, exception identity and cross-package last owner passed\n"
		, "failures.pl": "partial result released the meter, invalid input made no call, foreign owner refused and binding remained usable\n"};
	execFileSync("perl",["-c","tests/fixtures/candidate-perl-pair/installed-origin.pl"],{stdio: "pipe"});
	const rows=await runPerlPairClients(async (name,[client,...order])=>{assert.equal(name,"installed-origin.pl");return JSON.stringify({client,order,loaded,output: messages[client]});},arch,files,clients);
	assert.equal(rows.length,4);assert.deepEqual(rows.map(r=>r.source),[...Object.values(clients),...Object.values(clients)].map(b=>sha256(b)));
	for(const change of [
		r=>r.client="failures.pl"
		, r=>r.order.reverse()
		, r=>r.output=messages["failures.pl"]
		, r=>delete r.loaded["LeanBridge/Gauge.pm"]
		, r=>r.loaded["auto/LeanBridge/Inspector/Inspector.so"]=xs]){
		const r=structuredClone(rows[0]);change(r);assert.throws(()=>checkPerlPairClient(r,"installed.pl",["Gauge","Inspector"],arch,files));
		}
});
