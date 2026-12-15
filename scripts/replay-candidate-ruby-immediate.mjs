/** @file Reopen all four Dials gems and reinstall each distinct, authenticated gem on a separate Ruby-only runner. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkNominalPrimitiveSubtypeRubyArchive as openGem} from "../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsOrdinaryRubyTree,dialsRoutes} from "./lib/candidate-dials.mjs";
import {checkDialsInstall,rubyDialsOrder,rubyDialsProducer} from "./lib/candidate-dials-replay.mjs";
import {installDials} from "./lib/candidate-ruby-immediate-install.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
const key="lean-bridge/package-receipt.json",api="lib/lean_bridge/dials/sync_iterator.rb",hash=v=>sha256(canonicalJson(v));
const {verifier,run,job}=rubyDialsProducer,limit=192;
const spec={
	verifier
	, groups: dialsRoutes
	, workflow: "candidate-ruby-immediate.yml"
	, tag: "ci/vo1224-ruby-immediate/"
	, title: "Install the exact Ruby Dials gems and exercise synchronous iterators"
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify both revisions and prepare Ruby and Lean"
		, "Produce both Ruby author selections twice and run the installed applications"
		, ...dialsRoutes.map(r=>"Retain "+r+" Dials archives and observations")]
	, checkOrder: rubyDialsOrder
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["ruby-immediate-"+r+"-",limit]]))};
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const inputs=await dialsInputs(await realpath(checkout)),sources=inputs.sources;
assert.equal(hash(sources),"7df7364557063066922db1fac28813f4d93c15082a4e438da5b51638f21dfa28");
const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),origin=fetchCandidateTrialOrigin(spec,{run,job});
const routes={},uploads={},groups={},reinstalled={},ruby=await realpath(process.env.LEAN_BRIDGE_RUBY);
let publicReview;
for(const route of dialsRoutes)
{
	const upload=origin.uploads[route];uploads[route]={id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest};
	const reviewed=route==="reviewed-ir",scratch=await mkdtemp(join(tmpdir(),"ruby-dials-author-"));
	try
	{
		const project=join(scratch,"author"),cfg=await inputs.configure(project,route,reviewed?publicReview:undefined),tree=(await inspectLeanProject(project)).sourceTreeSha256;
		if(reviewed)assert.notEqual(tree,dialsOrdinaryRubyTree);else assert.equal(tree,dialsOrdinaryRubyTree);
		await withBoundedCandidateArchive(upload,null,limit,async root=>{
			await assertTrialNames(root,["first","second","group.json"]);const g=await readTrialJson(join(root,"group.json")),trials=[],matched=[];
			for(const [i,pass] of ["first","second"].entries())
{
				const folder=join(root,pass),handoff=join(folder,"handoff"),name="dials-1.0.0-x86_64-linux.gem",path="archives/"+name;
				await assertTrialNames(folder,["binding-ir.json","host-export-evidence.json","handoff","trial.json","lean-bridge.exports.json",...reviewed?["dials.binding-ir.json"]:[]]);
				await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",path]);
				assert.deepEqual(await readTrialJson(join(folder,"lean-bridge.exports.json")),cfg);
				const ir=await readTrialJson(join(folder,"binding-ir.json")),ev=await readTrialJson(join(folder,"host-export-evidence.json"));
				const rawIr=Buffer.from(canonicalJson(ir)),rawEv=Buffer.from(canonicalJson(ev)),sites=dialsSites(ir);
				if(publicReview)assert.deepEqual(ir,publicReview);else publicReview=ir;
				if(reviewed)assert.deepEqual(await readTrialJson(join(folder,"dials.binding-ir.json")),publicReview);
				assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256,ev.selection.synchronousIO,ev.selection.asyncIterators,ev.selection.taskExports],[tree,reviewed?hash(publicReview):null,true,[],[]]);
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
				assert.deepEqual(receipt.component,ir.component);assert.deepEqual(receipt.source,{treeSha256: tree});assert.equal(receipt.packages.length,1);assert.equal(receipt.profiles.length,1);
				const [p]=receipt.packages,[profile]=receipt.profiles,[a]=p.artifacts,archivePath=join(handoff,path);
				assert.deepEqual([p.name,p.version,p.target,p.ecosystem,p.profile,p.role,p.runtimeDelivery,p.requires,p.artifacts.length,a.path],["dials","1.0.0","rubygems","rubygems","native-ruby-io-v1","component","embedded",[],1,path]);
				assert.deepEqual([profile.id,profile.bindingIrSha256,profile.runtimeIdentity],[p.profile,hashBindingIr(ir),p.runtimeIdentity]);
				const receiptBytes=execFileSync("bash",["-o","pipefail","-c",'tar -xOf "$1" data.tar.gz | tar -xzOf - "$2"',"gem",archivePath,key],{maxBuffer: 2<<20});
				const m=JSON.parse(receiptBytes);assert.equal(receiptBytes.toString(),canonicalJson(m));
				assert.deepEqual([m.kind,m.profile,m.name,m.version,m.requirePath,m.component,m.bindingIrSha256,m.runtimeIdentity,m.sourceTreeSha256],
					["lean-bridge-native-ruby-io",p.profile,p.name,p.version,"lean_bridge/dials",ir.component,profile.bindingIrSha256,p.runtimeIdentity,tree]);
				const members=openGem({archive: await readFile(archivePath),artifact: a,receiptBytes,files: {...m.files,[key]: {bytes: receiptBytes.length,sha256: sha256(receiptBytes)}}});
				assert.deepEqual(members.get("lean-bridge/binding-ir.json"),rawIr);assert.deepEqual(members.get("lean-bridge/elaboration.json"),rawEv);
				assert.ok(members.has(api)&&!members.has("lib/lean_bridge/dials/task_runtime.rb"));
				const runtime=JSON.parse(members.get("lean-bridge/runtime.json"));for(const n of ["liblean_bridge_native.so","libleanshared.so"])
					assert.equal(sha256(members.get("lib/lean_bridge/dials/native/linux-x64/"+n)),runtime.files["lib/"+n].sha256);
				const expected={gem: a.sha256,embeddedReceipt: sha256(receiptBytes),runtimeIdentity: p.runtimeIdentity,publicApi: sha256(members.get(api)),original: sha256(inputs.client),boundary: sha256(inputs.boundary)};
				const trial=await readTrialJson(join(folder,"trial.json")),install=trial.semantic.install;checkDialsInstall(install,expected);
				const semantic={tree,receipt: result.receiptSha256,ir: hash(ir),elaboration: hash(ev),package: p,sites,install};
				assert.deepEqual(trial,{candidate: corpusCandidate,verifier,route,pass,sources,semantic});
				assert.equal(hash(semantic),origin.builds[route][i]);matched.push({original: hash(trial),semantic: hash(semantic)});trials.push(trial);
				if(i===0)
{
					const fresh=await installDials(ruby,a,archivePath,inputs,rawIr,rawEv);checkDialsInstall(fresh,expected);
					reinstalled[route]=fresh;assert.deepEqual({...fresh,interpreter: install.interpreter},install);
}
}
			assert.deepEqual(trials[0].semantic,trials[1].semantic);assert.notEqual(matched[0].original,matched[1].original);
			assert.deepEqual(g,{candidate: corpusCandidate,verifier,route,trials: matched,sources});groups[route]=hash(g);routes[route]={group: g,trials};
			console.log("Verified and reinstalled the "+route+" Ruby Dials gem.");
		});
	}finally
	{await rm(scratch,{recursive: true});}
}
const a=routes["ordinary-source"].trials[0].semantic,b=routes["reviewed-ir"].trials[0].semantic;
assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.package.artifacts[0].sha256,b.package.artifacts[0].sha256);
assert.equal(hash(groups),origin.comparison);const r={schemaVersion: 1,scope: "installed-ruby-synchronous-iterator",candidate: corpusCandidate,verifier,hosted: {...origin.hosted,uploads},log: origin.log,comparison: origin.comparison,routes,reinstalled};
await writeFile(out,canonicalJson(r),{flag: "wx"});console.log("Verified Ruby Dials receipt: "+hash(r));
