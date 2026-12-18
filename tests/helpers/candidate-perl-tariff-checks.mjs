/** @file Distinct source and runtime controls for borrowed Perl functions, owned closures, and Ticket exchanges. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {traceCpanInstall} from "../../src/release/cpan-install-trace.mjs";
import {perlTariffSealedEntry,perlWorkerSealedEntry} from "../../scripts/lib/candidate-perl-worker-seal.mjs";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";
import {checkPerlEvidenceModule} from "../../scripts/lib/candidate-perl-proof.mjs";
import {perlTariffClients,perlTariffSites,checkTariffRuntime,tariffOptions} from "../../scripts/lib/candidate-perl-tariff.mjs";
const get=p=>readFileSync(new URL("../../"+p,import.meta.url));
test("Tariff requires actual Perl applications and distinct callback, closure and Ticket sites",()=>{
	assert.equal(Object.keys(perlTariffClients(get)).length,5);assert.throws(()=>perlTariffClients(p=>p.endsWith("tariff-incoming.pl")?Buffer.from("1;"):get(p)));
	const make=opts=>leasedClosureFieldReviewedIr({staged: true,...opts}),ir=make(tariffOptions);
	const sites=perlTariffSites(ir);assert.equal(sites.ticket,"lean:Owned.Ticket");assert.equal(sites.incoming.closure,sites.application.function);
	for(const k of ["hostFunctions","incoming","ticketExchange"])assert.throws(()=>perlTariffSites(make({...tariffOptions,[k]: false})));
	for(const mutate of [r=>{r.types.find(t=>t.id===sites.incoming.visitor).callable.parameters[0].ownership="lease";}
		, r=>{r.declarations.find(d=>d.id==="lean:Owned.passApplicationQuote").result.lifetime.scope="call";}
		, r=>{r.declarations.find(d=>d.id==="lean:Owned.ticketSerial").parameters[0].type={kind: "primitive",name: "uint32"};}]){
		const bad=structuredClone(ir);mutate(bad);assert.throws(()=>perlTariffSites(bad));
		}
	checkPerlEvidenceModule("LeanBridge::TariffQuotes");assert.throws(()=>checkPerlEvidenceModule("LeanBridge::Runtime"));
});
test("reject skipped lifetime observations, changed runtime identities, or missing second Ticket",()=>{
	const labels=s=>s.split(" ").map(k=>[k,k==="held"?2:k==="afterShutdown"?0:1]),identity={version: "5.36.3",archname: "t",useithreads: "define"};
	const x={fields: {version: identity.version,arch: "t",threads: "threaded",installReceiptSha256: "1".repeat(64),baseline: 1,after: 1,held: 2,shutdown: 0,stageCalls: 1,staged: 44,staleVisits: 0,recovered: 42}
		, host: {baseline: 1,settled: Array(6).fill(1),held: 2,afterShutdown: 0,hostCalls: 3,reentries: 1}
		, incoming: labels("baseline success error held lease errorLease nested fresh afterShutdown")
		, application: labels("baseline expired held forward nested ticket42 ticket71 fresh afterShutdown")};
	checkTariffRuntime(x,identity);
	for(const alter of [v=>v.application.splice(6,1),v=>v.incoming[4][1]++,v=>v.host.settled.pop(),v=>v.fields.staleVisits++,v=>v.fields.threads="unthreaded"])
{
		const v=structuredClone(x);alter(v);assert.throws(()=>checkTariffRuntime(v,identity));
}
});
test("the Tariff loader trace matches the frozen owned-value tracer and rejects changed bytes",async t=>{
	const root=await mkdtemp(join(tmpdir(),"cpan-tariff-trace-"));t.after(()=>rm(root,{recursive: true,force: true}));
	const pkg=join(root,"package"),lib=join(root,"installed"),rel="LeanBridge/TariffQuotes",xs=Buffer.from("test extension"),outputSha256=sha256(xs);
	const marker="__LEAN_BRIDGE_OWNED_XS_SHA256__",source=Buffer.from("expected="+marker+"\n"),path=rel+".pm",pre="prebuilt/x.so",abi={api_version: "36",useithreads: "define"};
	const m={module: "LeanBridge::TariffQuotes",runtimeIdentity: "1".repeat(64)
	, ownedValues: {callbackArgumentIdentity: "canonical-while-live"
		, hostInputRecords: [{type: "lean:Owned.Tariff",input: "LeanBridge::TariffQuotes::TariffInput",fields: ["quote"],lifetime: "call"}]}
		, files: {["lib/"+path]: sha256(source),[pre]: outputSha256}
		, prebuilt: [{abi,path: pre}]};
	await Promise.all([mkdir(join(pkg,"lib/LeanBridge"),{recursive: true}),mkdir(join(lib,rel),{recursive: true}),mkdir(join(lib,"auto",rel),{recursive: true})]);
	await writeFile(join(pkg,"lean-bridge-package.json"),JSON.stringify(m));await writeFile(join(pkg,"lib",path),source);
	await writeFile(join(lib,rel,"install-receipt.json"),JSON.stringify({operation: "prebuilt-xs",abi,outputSha256}));
	await writeFile(join(lib,"auto",rel,"TariffQuotes.so"),xs);await writeFile(join(lib,path),"expected="+outputSha256+"\n");
	const entry=perlTariffSealedEntry(m,source,outputSha256);
	const trace=await traceCpanInstall({packageRoot: pkg,installRoot: lib});assert.deepEqual(trace.files[0],entry);
	assert.throws(()=>perlWorkerSealedEntry(m,source,outputSha256));
	assert.throws(()=>perlTariffSealedEntry({...m,module: "LeanBridge::Runtime"},source,outputSha256));
	assert.throws(()=>perlTariffSealedEntry(m,Buffer.from("other bytes"),outputSha256));
	await writeFile(join(lib,path),"expected="+outputSha256+"\nchanged");await assert.rejects(traceCpanInstall({packageRoot: pkg,installRoot: lib}));
});
