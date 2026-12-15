/** @file Build, install and relocate both author routes of the candidate's scalar Fin wheels, gems and crates. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {portableSignatureHistory,checkPortableSignatureInputs,checkPortableSignatureBuild} from "./lib/repaired-portable-signature-builds.mjs";
import {checkRecursivePacketCapture} from "./lib/repaired-recursive-packet-build.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {checkDirectFinDeclarations,configureDirectFin,directFinContract,directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {directPortable,directPortableInputs,portableFinBoundCallers,portableFinOutput,portableFinReview,portableFinTrees} from "./lib/candidate-direct-fin-portable.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {portableLive,portableLiveInputs,portableLiveSettings,portableLiveTrees,portableLiveBounds} from "./lib/candidate-portable-dependent.mjs";
import {boundaryOutput,checkLiveBindings,configureLive,liveRefinements,livePins} from "./lib/candidate-managed-dependent.mjs";
import {portableDefaultHosts,portableDefaultInputs,portableDefaultTrees,portableDefaultOutput,checkRustDefaults} from "./lib/candidate-portable-defaults.mjs";
import {managedDefaultPins,checkDefaultSites} from "./lib/candidate-managed-defaults.mjs";
import {portablePacketHosts,portablePacketPins,portablePacketInputs,packetMemberSites,rejectRustPacket} from "./lib/candidate-portable-packet-inputs.mjs";

const [checkout,dest,...rest]=process.argv.slice(2),live=rest[0]==="--dependent",defaults=rest[0]==="--defaults",packet=/^--packet-(aliases|variants|recursive)$/u.exec(rest[0]??"")?.[1],kind=packet?"packet":defaults?"defaults":"Fin";
const repair=rest.at(-1)==="--repair",product=repair?workshopPackageProduct:corpusCandidate;
assert.ok(checkout&&dest);assert.deepEqual(rest,[...packet?["--packet-"+packet]:live?["--dependent"]:defaults?["--defaults"]:[],...repair?["--repair"]:[]]);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=packet?await portablePacketInputs(cwd,packet,product):defaults?await portableDefaultInputs(cwd,product):live?await portableLiveInputs(cwd,product):await directPortableInputs(cwd,repair);
const signature=repair&&(defaults||live)?defaults?"defaults":"dependent":null,history=signature?await portableSignatureHistory(signature):null,roots=new Set();
if(signature)checkPortableSignatureInputs(signature,history,inputs.sources);
const lane=packet?{hosts: portablePacketHosts,...portablePacketPins[packet],bounds: Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)])),label: "portable-packet-"+packet}
	:defaults?{hosts: portableDefaultHosts,trees: portableDefaultTrees,review: managedDefaultPins.review,bounds: Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)])),label: "portable-defaults"}
		:live?{hosts: portableLive,trees: portableLiveTrees,review: livePins.review,contract: liveRefinements,check: checkLiveBindings,bounds: portableLiveBounds,label: "portable-dependent"}
			:{hosts: directPortable,trees: portableFinTrees,review: portableFinReview,contract: directFinContract,check: checkDirectFinDeclarations,bounds: portableFinBoundCallers,label: "portable"};
const {load,sources,review,client,bounds}=inputs,{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const targets=Object.values(lane.hosts).map(o=>o.target),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const configure=async(p,route)=>{
	const cfg=defaults||packet?await inputs.configure(p,route):live?await configureLive(cwd,p,route,review,portableLiveSettings):await configureDirectFin(cwd,p,route,review,targets);assert.equal((await inspectLeanProject(p)).sourceTreeSha256,lane.trees[route]);return cfg;
};
if(dest==="--preflight")
{
	const tmp=await mkdtemp(join(tmpdir(),"portable-fin-inputs-"));
	try
	{for(const route of directFinRoutes)await configure(join(tmp,route),route);}finally
	{await rm(tmp,{recursive: true});}
	console.log(packet?"Verified "+packet+" author trees, portable projections and packet members.":defaults?"Verified both portable defaults source trees, reviewed defaults and original valid and invalid caller sources.":live?"Verified both portable value-dependent author trees, independent review and consumer inputs.":"Verified both portable author trees, fixed bounds, exact caller sources and shared transcript.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {retainPackageSetEvidence,copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs");
const env=nativeFixtureEnvironment(Object.keys(lane.hosts)),py=JSON.parse(env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(py.length,2);
const tools=Object.fromEntries(Object.entries({ruby: env.LEAN_BRIDGE_RUBY,cargo: env.LEAN_BRIDGE_CARGO,rustc: env.LEAN_BRIDGE_RUSTC}).map(([k,b])=>[k,execFileSync(b,["--version"],{encoding: "utf8"}).trim()]));
assert.match(tools.ruby,/^ruby 3\.3\.12 /u);assert.match(tools.cargo,/^cargo 1\.90\.0 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);
const output=resolve(dest),groups={};await mkdir(output);
for(const route of directFinRoutes)
{
	const folder=join(output,route),trials=[],reviewed=route==="reviewed-ir",compilations=[];await mkdir(folder);
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean "+lane.label+" build and installed "+kind+" callers");const first=pass==="first";
		const tmp=await mkdtemp(join(tmpdir(),"portable-fin-trial-")),dir=join(folder,pass);await mkdir(dir);
		try
		{
			const author=join(tmp,"author"),projectRoot=join(author,"project"),outputRoot=join(author,"release"),handoff=join(tmp,"handoff"),vendor=join(tmp,"vendor");await mkdir(author);
			const cfg=await configure(projectRoot,route);
			const options={projectRoot,outputRoot,targets,environment: env,cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			if(repair&&packet&&packet!=="recursive")
			{
				assert.deepEqual([built.project,built.output,built.targets],[await realpath(projectRoot),await realpath(outputRoot),targets]);
				compilations.push({pass,project: sha256(built.project),output: sha256(built.output),binding: built.bindingIrSha256,archives: built.packages.map(p=>p.sha256).sort()});
			}
			const modelBytes=await readFile(join(outputRoot,"native/component/model.json")),model=JSON.parse(modelBytes);
			assert.equal(model.bindingIrSha256,built.bindingIrSha256);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
			assert.equal(model.sourceIdentity.sourceTreeSha256,lane.trees[route]);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
			if(reviewed)assert.deepEqual([model.sourceIdentity.reviewedBindingIr.source,model.sourceIdentity.reviewedBindingIr.sourceSha256],[canonicalJson(review),lane.review]);
			let component;
			if(packet)
			{
				assert.deepEqual(packetMemberSites(packet,model.bindingIr),inputs.sites);
			}else if(defaults)
			{
				checkDefaultSites(model.bindingIr,reviewed?"value0":"arg0");
				const {assertOptionalParameterNativeComponent}=await load("tests/helpers/optional-parameter-packages.mjs");component=await assertOptionalParameterNativeComponent(outputRoot);
			}else
			{assert.deepEqual(Object.fromEntries(model.exports.map(x=>[x.name,x.refinements])),lane.contract);lane.check(model.bindingIr);}
			await copyPackageSetHandoff(outputRoot,handoff);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.equal(receipt.source.treeSha256,lane.trees[route]);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),[...targets].sort());
			const record=await prepareRustCorpusDependencies({rustRoot: join(outputRoot,"native/rust"),directory: author,handoff: vendor,environment: env});
			const deps={record,path: join(vendor,record.archive)};
			const release={
				sourceTree: lane.trees[route]
				, binding: built.bindingIrSha256
				, model: sha256(modelBytes)
				, receipt: result.receiptSha256
				, ...defaults?{component}:{}
				, archives: Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);assert.equal(p.role,"component");return [p.target,p.artifacts[0]];}))
				, vendor: record
			};
			if(repair&&packet==="recursive")
			{
				assert.deepEqual([built.project,built.output,built.targets],[await realpath(projectRoot),await realpath(outputRoot),targets]);
				assert.deepEqual(built.packages.map(p=>p.sha256).sort(),Object.values(release.archives).map(a=>a.sha256).sort());
				const capture={product,route,pass,project: sha256(built.project),output: sha256(built.output),cache: options.cache,targets: built.targets,config: hash(cfg),review: reviewed?hash(review):null,tree: release.sourceTree,binding: built.bindingIrSha256,model: release.model,receipt: release.receipt,archives: release.archives};
				checkRecursivePacketCapture(capture,{route,pass,config: cfg,review,release,roots});compilations.push(capture);
			}
			if(signature)
			{
				const original=history.records[route][pass].trial;
				assert.deepEqual(release,original.release,"package set or model changed on "+route+"/"+pass);
				assert.deepEqual([built.project,built.output,built.targets],[await realpath(projectRoot),await realpath(outputRoot),targets]);
				assert.deepEqual(built.packages.map(p=>p.sha256).sort(),Object.values(release.archives).map(a=>a.sha256).sort());
				const capture={
					product
					, route
					, pass
					, author: sha256(built.project)
					, output: sha256(built.output)
					, cache: options.cache
					, targets: built.targets
					, config: hash(cfg)
					, review: reviewed?hash(review):null
					, tree: release.sourceTree
					, binding: built.bindingIrSha256
					, model: release.model
					, receipt: release.receipt
					, archives: release.archives};
				checkPortableSignatureBuild(capture,original,hash(cfg),reviewed?lane.review:null,roots);compilations.push(capture);
			}
			await writeFile(join(dir,"model.json"),modelBytes,{flag: "wx"});await save(join(dir,"lean-bridge.exports.json"),cfg);
			if(reviewed)await save(join(dir,packet?"reviewed.binding-ir.json":"api.binding-ir.json"),review);
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(handoff,f),join(dir,f),constants.COPYFILE_EXCL);
			if(first)
			{
				await retainPackageSetEvidence(handoff,join(folder,"handoff"));await mkdir(join(folder,"vendor"));
				await copyFile(deps.path,join(folder,"vendor",record.archive),constants.COPYFILE_EXCL);await save(join(folder,"vendor","dependencies.json"),record);
			}
			else if(live||defaults||packet||repair)await retainPackageSetEvidence(handoff,join(folder,"second-handoff"));
			await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
			const clients={};
			for(const [h,{checks,target}] of Object.entries(lane.hosts))
			{
				const pkg=receipt.packages.find(p=>p.target===target),policy=packet?{success: packet+"-packet",module: "lean_"+packet,checks,boundary: lane.output,resolvePython: true,checkInstalledRust: (root,tools,clean,resolverEnv)=>rejectRustPacket(root,tools,clean,packet,inputs.invalid,resolverEnv)}
					:defaults?{success: "optional-parameter-"+h,module: "lean_defaults",checks,boundary: portableDefaultOutput,resolvePython: true,checkInstalledRust: (root,tools,clean,resolverEnv)=>checkRustDefaults(root,tools,clean,inputs.invalid,resolverEnv)}
						:{success: live?"dependent-fin-ok":h+"-fin-ok",module: live?"lean_dependentfin":"lean_native_fin",checks,boundary: live?boundaryOutput:portableFinOutput,resolvePython: true};
				const requestName=packet?packet+"-api":defaults?"optionalparameters":live?"dependentfin":"native-fin";
				const run=python=>runLanguageFinClient({profile: h,load,handoff,pkg,source: Buffer.from(client[h]),bounds: bounds[h],env,python,deps,policy,...repair?{requestName}:{}});
				const rows=[];for(const interpreter of h==="python"?py:[null])rows.push(await run(interpreter));clients[h]=rows;
				if(repair)for(const [i,trace] of rows.entries())checkPortableResolver(requestName,{profile: h,trace,pkg,vendor: record,version: ["3.11.18","3.12.16"][i],requires: trace.requires,client: sha256(client[h]),bounds: sha256(bounds[h])});
				if(h==="python")
				{
					assert.deepEqual(rows.map(x=>x.version),["3.11.18","3.12.16"]);assert.equal(rows[1].dependency,null);
					if(rows[0].dependency && first)
					{
						const o=rows[0].dependency,b=await readFile(join(env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS,o.version,o.archive));assert.equal(sha256(b),o.sha256);
						await writeFile(join(folder,o.archive),b,{flag: "wx"});
					}
				}
			}
			const observations=Object.fromEntries(Object.entries(clients).map(([h,xs])=>[h,xs.map(x=>({archive: x.archive,source: x.source,bounds: x.bounds,observations: x.observations}))]));
			const trial={pass,route,release,clients},semantic=hash({release,observations});await save(join(dir,"trial.json"),trial);
			if(signature)
			{
				assert.equal(semantic,history.groups[route].trials[first?0:1].semantic,"installed public outputs differ");
				if(defaults)assert.deepEqual(clients.rust[0].probes.lines,history.records[route][pass].trial.clients.rust[0].probes.lines);
			}
			trials.push({semantic,original: hash(trial)});console.log(route+"/"+pass+" verified "+semantic);
		}
		finally
		{await rm(tmp,{recursive: true});}
	}
	assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
	const group={route,candidate: product,verifier,sources,bounds: lane.bounds,tools,trials,...repair&&(packet||signature)?{compilations}:{}};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}
if(signature||repair&&packet==="recursive")assert.equal(roots.size,8);
assert.notEqual(...Object.values(groups));console.log("Verified "+lane.label+" "+kind+" routes: "+hash(groups));
