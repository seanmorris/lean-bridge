/** @file Check the public CPAN immediate-cursor contract without awarding installed credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {renderPerlIOBuild} from "../src/backends/perl/sync-io.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDialsTicket,dialsSites,perlDialsReviewSha} from "../scripts/lib/candidate-dials.mjs";
import {checkPerlCursorObservation,runPerlCursorClients} from "../scripts/lib/candidate-perl-immediate.mjs";
import {perlCursorSealedEntry,observeCursorPerlTrace} from "../scripts/lib/candidate-perl-worker-seal.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {checkPerlWorkerSealOracle} from "./helpers/candidate-perl-worker-seal-oracle.mjs";
import {checkCursorControl} from "../scripts/lib/candidate-perl-cursor-replay.mjs";
import {perlCursorTrees} from "../scripts/lib/candidate-perl-immediate.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";

test("the CPAN cursor interface includes a synchronous leased item and typed step error",()=>{
	const bytes=readFileSync(new URL("./fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(bytes);
	assert.equal(canonicalJson(ir),bytes.toString());assert.equal(sha256(bytes),perlDialsReviewSha);
	assert.match(checkDialsTicket(ir),/^[0-9a-f]{64}$/u);assert.equal(dialsSites(ir,"cpan").length,4);
	const method=v=>v.declarations.find(d=>d.source.declaration==="TicketPulls.tickets");
	const changes=[
		v=>{method(v).result.ownership="borrow";}
		, v=>method(v).effects.push("async")
		, v=>{v.errors.find(e=>e.id==="error:Step.TicketPulls.tickets").payload={kind: "primitive",name: "u32"};}
		, v=>{method(v).source.extensions["lean-bridge.dev/pull-protocol"].next="Dials.next";}
	];
	for(const change of changes)
	{
		const bad=structuredClone(ir);change(bad);assert.throws(()=>dialsSites(bad,"cpan"));
	}
});
test("Perl distinguishes undef, EOF, error stages, ownership, recovery and installed module origins",()=>{
	const arch="x86_64-linux",files={},loaded={};
	for(const n of ["Runtime","Dials"])for(const p of ["LeanBridge/"+n+".pm","auto/LeanBridge/"+n+"/"+n+".so"])
	{
		loaded[p]=sha256(p);files["lib/perl5/"+arch+"/"+p]={sha256: loaded[p]};
	}
	const r={
		counts: [0,10000,10101,10101]
		, empty: []
		, units: [[null],[null],[],[]]
		, first: [0]
		, factory: ["LeanBridge::Dials::Error::checked","Dials.checked","factory"]
		, step: ["LeanBridge::Dials::StepError::checked","Dials.checkedNext","step"]
		, after_step: []
		, before_io: [null]
		, io: ["LeanBridge::Dials::IOError","Dials.nextUnit","unit step"]
		, ticket: ["LeanBridge::Dials::StepError::tickets","TicketPulls.nextTicket",1,1,83,1]
		, recovered: [0,1]
		, state: "closed"
		, async_loaded: 0
		, loaded
	};
	assert.deepEqual(checkPerlCursorObservation(r,arch,files).units,[[null],[null],[],[]]);
	const changes=[
		v=>{v.units[1]=[];}
		, v=>{v.after_step=[null];}
		, v=>{v.step=v.factory;}
		, v=>{v.ticket[3]=0;}
		, v=>{v.ticket[5]=2;}
		, v=>{v.recovered=[];}
		, v=>{v.async_loaded=1;}
		, v=>{v.loaded["auto/LeanBridge/Dials/Dials.so"]=v.loaded["LeanBridge/Dials.pm"];}
	];
	for(const change of changes)
	{
		const bad=structuredClone(r);change(bad);assert.throws(()=>checkPerlCursorObservation(bad,arch,files));
	}
	assert.throws(()=>checkPerlCursorObservation(r,"x86_64-linux-thread-multi",files));
});
test("the frozen synchronous installer binds exactly the shipped Dials loader to the installed XS",async()=>{
	const get=name=>execFileSync("git",["show",corpusCandidate+":src/backends/perl/"+name]);
	const mod="LeanBridge::Dials",rel="LeanBridge/Dials",lib="liblbc_perl_"+sha256(mod)+".so",xs=sha256("xs");
	const l=sha256("ledger"),ledger={id: l,library: "liblb_task_resources_"+l+".so",sha256: sha256("native")};
	const path=rel+".pm",native=rel+"/native/"+ledger.library,loader=Buffer.from("my $xs='__LEAN_BRIDGE_OWNED_XS_SHA256__';\n");
	const manifest={module: mod,syncIO: {profile: "native-perl-io-v1",resourceLedger: ledger},files: {["lib/"+path]: sha256(loader),["lib/"+native]: ledger.sha256,"prebuilt/xs": xs},prebuilt: [{path: "prebuilt/xs"}]};
	await checkPerlWorkerSealOracle({manifest,loader,platform: get("Platform.pm"),seal: perlCursorSealedEntry,installer: renderPerlIOBuild(get("Build.pm").toString(),mod,lib,false,ledger)});
	const sealed=perlCursorSealedEntry(manifest,loader,xs);
	const files={[path]: {sha256: sealed.sha256},[native]: {sha256: ledger.sha256},["auto/"+rel+"/Dials.so"]: {sha256: xs}};
	const inspect=()=>observeCursorPerlTrace(manifest,{outputSha256: xs,operation: "prebuilt-xs"},files,"",loader);
	assert.deepEqual(inspect().files[0],sealed);files[path].sha256=sha256(loader);assert.throws(inspect);
	for(const change of [
		m=>{m.module="LeanBridge::Peer";}
		, m=>{m.hostImports={};}
		, m=>{m.taskDelivery={};}
		, m=>{m.syncIO.profile="native-perl-task-v1";}
		, m=>{delete m.syncIO.resourceLedger;}
		, m=>{m.files["lib/"+native]=xs;}
	]){
		const m=structuredClone(manifest);change(m);assert.throws(()=>perlCursorSealedEntry(m,loader,xs));
	}
});
test("an earlier process cannot supply the shutdown marker for the next CPAN cursor caller",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-perl-cursor-state-"));
	try
{
		const modes=[];
		await assert.rejects(runPerlCursorClients(dir,async(name,[mode])=>{
			assert.equal(name,"consumer.pl");modes.push(mode);assert.equal(await readFile(join(dir,"state"),"utf8"),"open");
			if(mode!=="shutdown")await writeFile(join(dir,"state"),"closed");return mode+" passed\n";
		},"x86_64-linux",{}),/consumer.pl shutdown/);
		assert.deepEqual(modes,["iterate","fork","shutdown"]);
}finally
{await rm(dir,{recursive: true});}
});
test("CPAN cursor replay rejects omitted, reordered or relabelled ABI trials and stale terminal logs",()=>{
	const verifier="a".repeat(40),sources={input: sha256("fixture")},events=[],hash=v=>sha256(canonicalJson(v));
	const tools=Object.fromEntries(perlProofConfigs.map(k=>[k,sha256(k)]));
	const trials=["first","second"].map(pass=>{
		const facts={},installs={};
		for(const [route,tree] of Object.entries(perlCursorTrees))
{
			const fact={tree,ir: perlDialsReviewSha,packs: {Runtime: {},Dials: {}}};facts[route]=fact;
			events.push(pass+"/"+route+" verified CPAN cursor handoff "+hash(fact));
			installs[route]=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>{
				const row={configuration,mode};
				events.push([pass,route,configuration,mode].join("/")+" exercised cold and relocated CPAN cursors "+hash(row));return row;
			}));
}
		return {pass,facts,installs};
	});
	const c={candidate: corpusCandidate,schemaVersion: 1,verifier,sources,tools,trials};
	events.push("Verified CPAN Dials on both author routes and all four ABIs in both modes "+hash(c));
	assert.equal(checkCursorControl(c,verifier,sources,events).length,32);
	const rows=v=>v.trials[1].installs["reviewed-ir"];
	for(const change of [v=>rows(v).pop(),v=>rows(v).reverse(),v=>{rows(v)[1].mode="prebuilt-only";},v=>{v.trials[1].facts["ordinary-source"].ir=sha256("other");}])
{
		const v=structuredClone(c);change(v);assert.throws(()=>checkCursorControl(v,verifier,sources,events));
}
	assert.throws(()=>checkCursorControl(c,verifier,sources,events.slice(1)));
	assert.throws(()=>checkCursorControl(c,verifier,sources,[events[0],...events]));
	assert.throws(()=>checkCursorControl(c,verifier,sources,events.toReversed()));
});
