/** @file Negative controls for the independent Gauge and Inspector replay. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPairControl,checkPairInstall,perlPairProducer,pairRoutes,primaryPairRoutes} from "../scripts/lib/candidate-perl-pair-replay.mjs";
import {observePairPerlTrace} from "../scripts/lib/candidate-perl-worker-seal.mjs";
import {pairOrders,pairRoles} from "../scripts/lib/candidate-perl-pair-client.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {perlPairBindings,perlPairTrees} from "../scripts/lib/candidate-perl-pair-project.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>sha256(String(v)),configuration="5.36.3-threaded",archname="x86_64-linux-thread-multi";
/**
 * Build a synthetic trace for mutation tests, never for installed evidence.
 *
 * @param mode - Installer policy to represent.
 */
function sample(mode)
{
	const identity={version: "5.36.3",archname,useithreads: "define",usemultiplicity: "define",ivsize: "8",ptrsize: "8"};
	const abi={...identity,api_version: "36",api_revision: "5"};delete abi.version;
	const executable=hex(configuration),packages={},clients={"installed.pl": "positive","failures.pl": "negative"},files={},traces={},evidence={},loaded={};
	const operation=mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only",base="lib/perl5/"+archname+"/",marker="__LEAN_BRIDGE_OWNED_XS_SHA256__";
	for(const role of pairRoles)
	{
		const relative="LeanBridge/"+role,path=relative+".pm",xsPath="auto/"+relative+"/"+role+".so",runtime=hex("shared");
		const raw=role==="Runtime"?"runtime entry":role+" "+marker,prebuilt=hex(role+" prebuilt"),xs=mode==="prebuilt-only"?prebuilt:hex(role+" compiled");
		const xsSource=hex(role+" XS"),m={module: "LeanBridge::"+role,runtimeIdentity: runtime,xs: "Component.xs",files: {["lib/"+path]: hex(raw),"prebuilt/xs": prebuilt,"Component.xs": xsSource},prebuilt: [{abi,path: "prebuilt/xs"}]};
		const loader=role==="Runtime"?undefined:Buffer.from(raw);if(loader)m.hostImports={profile: "native-perl-host-v1"};
		packages[role]={manifest: m,archive: hex(role+" archive"),loader};
		const text=raw.replace(marker,xs);loaded[path]=hex(text);loaded[xsPath]=xs;
		files[base+path]={bytes: text.length,sha256: hex(text)};files[base+xsPath]={bytes: 1,sha256: xs};
		const installation={schemaVersion: 1,operation,abi,outputSha256: xs};
		if(mode==="build-xs")Object.assign(installation,{sourceSha256: xsSource
			, runtimeIdentity: runtime
			, generatedCSha256: hex("source")
			, commands: [["cc","-c","_xs-build/"+role+".c"],["cc","_xs-build/"+role+".o","-o","_xs-build/"+role+".so"]]});
		const bytes=JSON.stringify(JSON.parse(canonicalJson(installation)))+"\n";
		files[base+relative+"/install-receipt.json"]={bytes: Buffer.byteLength(bytes),sha256: hex(bytes)};
		const trace=loader?observePairPerlTrace(m,installation,files,base,loader):{schemaVersion: 1
			, ecosystem: "cpan"
			, operation
			, nativePayloadUnchanged: true
			, runtimeIdentity: runtime
			, files: [{path,sha256: hex(raw),origin: "prepared-payload"},{path: xsPath,sha256: xs,origin: operation}]};
		traces[role]={installation,trace};evidence[role]={archive: packages[role].archive,operation,receipt: hash(installation),trace: hash(trace),xs};
	}
	const output={"installed.pl": "record identity, Math::BigInt copy, exception identity and cross-package last owner passed\n"
		, "failures.pl": "partial result released the meter, invalid input made no call, foreign owner refused and binding remained usable\n"};
	const cold=pairOrders.flatMap(order=>Object.keys(clients).map(client=>({order,client,output: output[client],source: hex(clients[client]),loaded})));
	return {row: {configuration,mode,interpreter: {configuration,identity,executableSha256: executable},files: hash(files),cold,relocated: structuredClone(cold),evidence}
		, traces,files,inputs: {configuration,mode,executable,packages,clients}};
}
test("replay binds the exact archives, selected ABI, both XS paths and both relocated callers",()=>{
	const check=({row,traces,files,inputs})=>checkPairInstall(row,traces,files,inputs);
	assert.deepEqual(check(sample("prebuilt-only")),check(sample("build-xs")));
	for(const change of [s=>s.row.interpreter.identity.version="5.38.2"
		, s=>s.row.evidence.Gauge.archive=s.inputs.packages.Inspector.archive
		, s=>s.traces.Runtime.installation.commands[0][2]="_xs-build/other.c"
		, s=>s.row.relocated.pop()
		, s=>{s.row.cold.reverse();s.row.relocated=structuredClone(s.row.cold);}
		, s=>{s.row.cold[0].loaded["LeanBridge/Gauge.pm"]=hex("global");s.row.relocated=structuredClone(s.row.cold);}
		, s=>s.inputs.clients["failures.pl"]="different application"
		, s=>s.inputs.packages.Gauge.loader=Buffer.from("foreign")
		, s=>{const p="lib/perl5/"+archname+"/LeanBridge/Gauge/install-receipt.json";s.files["other/LeanBridge/Gauge/install-receipt.json"]=s.files[p];delete s.files[p];s.row.files=hash(s.files);} ]){
		const s=sample("build-xs");change(s);assert.throws(()=>check(s),{code: "ERR_ASSERTION"});
		}
});
test("replay requires all 32 matrix positions and six build facts in the original job log order",()=>{
	const tools=Object.fromEntries(perlProofConfigs.map(k=>[k,hex(k)])),sources={a: hex("a")},history={b: hex("b")};
	const facts=Object.fromEntries(pairRoutes.map(r=>[r,{tree: perlPairTrees[r],binding: perlPairBindings[r],packs: {runtime: {archive: hex("rt")},component: {archive: hex(r),module: r==="peer"?"LeanBridge::Inspector":"LeanBridge::Gauge"}}}]));
	const installs=Object.fromEntries(primaryPairRoutes.map(r=>[r,perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({configuration,mode})))]));
	const c={schemaVersion: 1,candidate: corpusCandidate,verifier: perlPairProducer.verifier,sources,history,tools,trials: ["first","second"].map(pass=>({pass,facts,installs}))};
	const events=c.trials.flatMap(t=>[...pairRoutes.map(r=>t.pass+"/"+r+" verified CPAN pair handoff "+hash(facts[r]))
		, ...primaryPairRoutes.flatMap(r=>installs[r].map(row=>[t.pass,r,row.configuration,row.mode].join("/")+" CPAN pair callers passed before and after relocation "+hash(row)))]);
	events.push("Verified both CPAN host field builds and original callers "+hash(c));
	assert.equal(checkPairControl(c,sources,history,events).length,32);
	for(const mutate of [x=>x.trials[0].installs["reviewed-ir"].pop(),x=>x.trials.reverse(),x=>x.tools[configuration]=x.tools["5.38.2-threaded"],x=>x.verifier=corpusCandidate])
{
		const copy=structuredClone(c);mutate(copy);assert.throws(()=>checkPairControl(copy,sources,history,events),{code: "ERR_ASSERTION"});
}
	for(const log of [events.slice(1),[...events,events[0]],events.toReversed()])assert.throws(()=>checkPairControl(c,sources,history,log));
});
