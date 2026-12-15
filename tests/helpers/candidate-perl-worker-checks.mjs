/** @file Check Perl worker loader substitution against the generated installer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {checkPerlEvidenceModule} from "../../scripts/lib/candidate-perl-proof.mjs";
import {checkPerlWorkerOutput,perlWorkerInputs,workerInstallerText} from "../../scripts/lib/candidate-perl-worker-contract.mjs";
import {renderPerlIOBuild} from "../../src/backends/perl/sync-io.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {perlWorkerDists} from "../../scripts/lib/candidate-perl-worker-deps.mjs";
import {perlWorkerSealedEntry,observeWorkerPerlTrace} from "../../scripts/lib/candidate-perl-worker-seal.mjs";
import {checkPerlWorkerSealOracle} from "./candidate-perl-worker-seal-oracle.mjs";
const product=process.env.LEAN_BRIDGE_TEST_REPAIRED_CPAN==="1"?workshopPackageProduct:corpusCandidate;
test("host loader sealing agrees with the generated Perl installer and cannot excuse other installed changes",async()=>{
	const get=p=>execFileSync("git",["show",product+":"+p]),base=workerInstallerText(get("src/backends/perl/Build.pm")),platform=get("src/backends/perl/Platform.pm");
	const id="1".repeat(64),ledger={id,library: "liblb_task_resources_"+id+".so",sha256: "2".repeat(64)};
	for(const role of ["Workshop","Peer"])
{
		const mod="LeanBridge::"+role,rel="LeanBridge/"+role,path=rel+".pm",xs="a".repeat(64),marker="__LEAN_BRIDGE_OWNED_XS_SHA256__";
		const lib="liblbc_perl_"+sha256(mod)+".so",loader=Buffer.from("my $xs='"+marker+"';\n"),installed=Buffer.from("my $xs='"+xs+"';\n");
		const other=rel+"/native/"+lib,manifest={module: mod,hostImports: {profile: "native-perl-task-v1"},files: {["lib/"+path]: sha256(loader),["lib/"+other]: id,"prebuilt/xs": xs},prebuilt: [{path: "prebuilt/xs"}]};
		await checkPerlWorkerSealOracle({manifest,loader,installer: renderPerlIOBuild(base,mod,lib,true,ledger,true),platform});
		const receipt={operation: "prebuilt-xs",outputSha256: xs},files={[path]: {sha256: sha256(installed)},[other]: {sha256: id},["auto/"+rel+"/"+role+".so"]: {sha256: xs}};
		const trace=observeWorkerPerlTrace(manifest,receipt,files,"",loader);assert.deepEqual(trace.files[0],{path,sha256: sha256(installed),origin: "sealed-xs-loader",sourceSha256: sha256(loader)});
		for(const bad of [Buffer.from("unsealed"),Buffer.from(marker+marker)])
{
			assert.throws(()=>perlWorkerSealedEntry({...manifest,files: {["lib/"+path]: sha256(bad)}},bad,xs));
}
		for(const k of Object.keys(files))
{const changed=structuredClone(files);changed[k].sha256="f".repeat(64);assert.throws(()=>observeWorkerPerlTrace(manifest,receipt,changed,"",loader));}
		assert.throws(()=>perlWorkerSealedEntry({...manifest,hostImports: null},loader,xs));assert.throws(()=>perlWorkerSealedEntry(manifest,loader,xs+"\n"));
}
});
test("the frozen generator receives the exact UTF-8 installer template, not a binary buffer",()=>{
	const raw=execFileSync("git",["show",product+":src/backends/perl/Build.pm"]),text=workerInstallerText(raw);
	const id="a".repeat(64),ledger={id,library: "liblb_task_resources_"+id+".so",sha256: "b".repeat(64)};
	for(const name of ["LeanBridge::Workshop","LeanBridge::Peer"])
{
		const lib="liblbc_perl_"+sha256(name)+".so",render=x=>renderPerlIOBuild(x,name,lib,true,ledger,true);
		assert.throws(()=>render(raw),/split/u);assert.ok(render(text).includes(lib));assert.ok(render(text).includes("IO::Async::Loop"));
}
	assert.throws(()=>workerInstallerText(Buffer.concat([raw,Buffer.from("\n")])));
});
test("the independent CPAN worker must observe the primary object, callback reply, error payload and sibling shutdown",()=>{
	const get=f=>execFileSync("git",["show",product+":"+f]);assert.equal(Object.keys(perlWorkerInputs(get).clients).length,3);
	for(const [file,term] of [["public.pl","refaddr($got)==refaddr($copy)"],["installed-pair.pl","consumer did not use the relocated package"],["error-policy.pl","wrong mismatch diagnostic"]])
{
		assert.throws(()=>perlWorkerInputs(f=>f.endsWith("/"+file)?Buffer.from(get(f).toString().replace(term,"not checked")):get(f)));
}
	assert.deepEqual(Object.keys(perlWorkerDists),["Future-0.54","IO-Async-0.805","Struct-Dumb-0.14"]);
	for(const mod of ["LeanBridge::Workshop","LeanBridge::Peer"])
{checkPerlEvidenceModule(mod,{archive: true});assert.throws(()=>checkPerlEvidenceModule(mod));}
	assert.throws(()=>checkPerlEvidenceModule("LeanBridge::Runtime",{archive: true}));
});
test("require both load orders, exact public output and balanced worker policy in each",()=>{
	const publicText="Generated Perl Future and Cursor APIs preserved objects and failures, demand, reentry and scoped cancellation\n",pair="Independent Perl worker objects, reentry, load order and sibling shutdown passed\n";
	const sample={public: publicText,orders: [["Workshop","Peer"],["Peer","Workshop"]].map(order=>({order,pair,policy: {outer: order[0],worker: order[1],before: 23,after: 42,destructions: 1,nativeFailureId: 1,injectedFailureId: 2,caught: 1,reads: 1,workerCalls: 1,liveIdentities: 0}}))};
	checkPerlWorkerOutput(sample);
	for(const mutate of [x=>x.orders.pop(),x=>{x.orders[1]=x.orders[0];},x=>{x.orders[0].policy.before=42;},x=>{x.orders[1].policy.liveIdentities=1;},x=>{x.public=pair;}])
{
		const x=structuredClone(sample);mutate(x);assert.throws(()=>checkPerlWorkerOutput(x));
}
});
