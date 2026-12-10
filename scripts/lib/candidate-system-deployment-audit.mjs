/** @file Classify the scope of original installed-system witnesses, independently of their assertions. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {oracleDeploymentVerdict} from "./candidate-oracle-deployment-verdict.mjs";
import {frozenWitSdkMoves} from "./candidate-wit-sdk-verdict.mjs";
import {addWitMeterCells} from "./candidate-wit-meter-cells.mjs";
import {addWitExchangeCells} from "./candidate-wit-exchange-cells.mjs";
import {addWitImmediateCells,immediateRevision} from "./candidate-wit-immediate-cells.mjs";
import {addWitDeliveryCells,witDeliveryRevision} from "./candidate-wit-delivery-cells.mjs";
import {cursorDeployment} from "./candidate-wit-cursor-deployment.mjs";
import {readChooseDeployment} from "./candidate-wit-choose.mjs";
import {readPairDeployment} from "./candidate-wit-pair.mjs";
import {readWitReturnDeployment} from "./candidate-wit-return-deployment.mjs";
import {readWitCallbackDeployment} from "./candidate-wit-callback-deployment.mjs";
import {readScalarDeployment,readU32Deployment} from "./candidate-wit-scalar-deployment.mjs";
import {frozenDialsFinding} from "./candidate-wit-dials-verdict.mjs";
import {frozenNativeDials} from "./candidate-native-dials-verdict.mjs";
import {frozenCallbackMoves} from "./candidate-callback-sdk-verdict.mjs";

const hosts=["c","cpp","wit-wasi"],routes=["ordinary","reviewed"];
const controlDigest="8b83a580cfe944381caa3f66730286192e96563125362706e4ae8c23678e3b1f";
/**
 * Decode the original hosted relocation control, including failing launches.
 *
 * @param raw - Pinned bytes of the hosted linker audit.
 */
export function defaultSystemDeployment(raw)
{
	assert.equal(sha256(raw),controlDigest,"Wrong unmodified deployment control");
	const r=JSON.parse(raw);
	assert.deepEqual([r.candidate,r.run,r.job,r.verifier,r.report],[candidate,48152513061,147783104797,"81eea747582930531f00bbf07dd2fd1a8bacbb4c","c145762b02d4c4a513f9ddce29614ac70ce73a58cd33eb6121f26d2bc9d1be85"]);
	const results=[];for(const route of routes)for(const host of hosts)
	{
		const modes=r.routes[route][host].details;
		for(const [mode,result] of Object.entries(modes))
		{
			const isDefault=["pkg-config","cmake-default"].includes(mode);
			assert.equal(result.first,0);assert.equal(result.relocated,isDefault?127:0);
			assert.equal(result.runpath.some(p=>p.startsWith("$ORIGIN/")),!isDefault);
			results.push({route,host,mode,isDefault,first: result.first,moved: result.relocated});
		}
	}
	assert.equal(results.filter(r=>r.isDefault).length,10);
	return {status: "blocked",case: "host-null",receipt: "systems-link-audit",sha256: controlDigest,run: r.run,job: r.job,results};
}

/**
 * Read the independent local install-tree replay. Never count it as hosted evidence or as new matrix rows.
 *
 * @param raw - Original receipt for both public CMake interfaces on the shipped packages.
 */
export function installedSystemDeployment(raw)
{
	const digest="4f707f12a0c69cb0c39407c231995ce21b1ea3718b44b989b252e4df4028730f";
	assert.equal(sha256(raw),digest,"Wrong CMake install-tree control");
	const r=JSON.parse(raw),results=[];
	assert.deepEqual([r.scope,r.candidate,Object.keys(r.routes).sort()],["local-default-cmake-install",candidate,routes]);
	for(const route of routes)
	{
		const row=r.routes[route].results;
		assert.deepEqual(Object.keys(row).sort(),["c/config","c/pkg-config","cpp/config","cpp/pkg-config","wit-wasi/pkg-config"]);
		for(const [id,v] of Object.entries(row))
		{
			assert.equal(v.sameInstalledBinary,true);const [host,mode]=id.split("/");
			results.push({route,host,mode,built: v.built.exit,installed: v.installed.exit,moved: v.relocated.exit});
		}
	}
	assert.equal(r.status,results.every(v=>v.built===0&&v.installed===0&&v.moved===0)?"passed":"blocked");
	return {receipt: "systems-cmake-install",sha256: digest,status: r.status,results};
}

// Each entry records a reviewed execution path, not a search through today's helpers.
// 'candidate' locations refer to the original installed tests; others to the verifier pinned by the receipt.
const V=(file,code)=>({file: "scripts/"+file+".mjs",code}),C=(file,code)=>({candidate: true,file: "tests/helpers/"+file+".mjs",code});
const T=(file,code)=>({candidate: true,file: "tests/"+file+".test.mjs",code});
const stage=V("run-candidate-c-family-corpus","await stageObservedPackageTest(");
const adjust=V("lib/candidate-c-family-relocation",'flags.map(f=>f===rpaths[0] ? "-Wl,-rpath,"+runpath : f)');
const copiedWit=C("copied-fixture-install",'const linkFlags = profile === "wit-wasi" ? flags.map');
const corpusWit=C("type-corpus-wit",'...flags.slice(3), "-Wl,-rpath,$ORIGIN/lib"');
const corpusC=C("type-corpus-c-family",'...flags.filter(flag => !flag.startsWith("-Wl,-rpath,")), "-Wl,-rpath,$ORIGIN/lib"');
const nominal=routes.flatMap(r=>["full","result-only"].map(m=>"nominal-primitive-subtype-native-"+r+"-"+m+"-installed"));
const selectWit=C("type-corpus-native",'await installedWitCorpus('),selectC=C("type-corpus-native",'await installedCFamilyCorpus(');
const shippedLauncher="relocated-shipped-launcher";
const entries=[
	[["wit-immediate"],immediateRevision,shippedLauncher,[V("replay-candidate-wit-immediate","await rename(join(stage,stem),sdk)"),V("replay-candidate-wit-immediate",'PATH: "/no-author-tools"'),V("replay-candidate-wit-immediate","run(join(sdk,pkg.runner)")]]
	, [["wit-delivery"],witDeliveryRevision,shippedLauncher,[V("lib/candidate-workshop-delivery-replay","await rename(join(stage,stem),sdk)"),V("lib/candidate-workshop-delivery-replay",'PATH: "/no-author-tools"'),V("lib/candidate-workshop-delivery-replay","run(runner,")]]
	, [["wit-meters"],"a6b4e28f72a7a3d9de8ab187473dcf74bf158bae",shippedLauncher,[V("run-candidate-wit-meters","await rename(archived,dir)"),V("run-candidate-wit-meters",'env: {PATH: "/no-author-tools"'),V("run-candidate-wit-meters","standalone: await runGuest(join(dir,packages[route].command)")]]
	, [["wit-exchange"],"34fd7e8f86f8ab85651187957d5dc8d96030cade",shippedLauncher,[V("run-candidate-wit-exchange","await rename(join(stage,stem),moved)"),V("run-candidate-wit-exchange",'env: {PATH: "/no-author-tools"'),V("run-candidate-wit-exchange","await run(join(moved,runner)")]]
	, [["c-family-c-callables","c-family-cpp-callables","c-family-c-structured-callables","c-family-cpp-structured-callables","c-family-native-compounds"],"8e267953ec7246f836a462921b2123f1d51b0209","relinked",[stage,V("lib/candidate-handoff-observer","await observeCFamilyConsumer(options,observed,"),adjust]]
	, [["native-recursive"],"1815812c01aebebae57d866f8144ead8fcbc2cb9","relinked",[stage,V("lib/candidate-handoff-observer","await observe(options,observed,"),adjust]]
	, [["native-specializations"],"c4e6a803173565b79580cec16e1cbc33c9795755","relinked",[V("run-candidate-native-specializations","await observeCFamilyConsumer("),adjust]]
	, [["direct-fin"],"66a7e113174987a08114c8aebc69e14ff3d8730c","relinked",[V("run-candidate-direct-fin","await captureCFamilyDeployment("),adjust]]
	, [["native-aliases-fields","native-lists-fields"],"88055fa31436bc2ff4bd280a5cc59fe220b9bc93","relinked",[stage,V("lib/candidate-handoff-observer","await observe(options,observed,"),adjust]]
	, [["native-wit-callables"],"31bb6605c2f8e20db4951368bc2340dd3603b5cf","relinked",[stage,V("lib/candidate-handoff-observer","await observe(options,observed,"),copiedWit]]
	, [["native-wit-structured-callables"],"fa959bd9d9dc2acb34efa39d0ad713fd5514d77d","relinked",[stage,V("lib/candidate-handoff-observer","await observe(options,observed,"),copiedWit]]
	, [["native-wit-compounds"],"31bb6605c2f8e20db4951368bc2340dd3603b5cf","relinked",[stage,corpusWit]]
	, [["wit-collections"],"9183fedd8fae591272974d8ae2c47db94403724c","relinked",[stage,corpusWit]]
	, [["wit-direct-fin"],"0f0dbaa08099d37eedfd67dc75c24a94a2b2676b","relinked",[V("run-candidate-wit-direct-fin","await installedWitCorpus("),corpusWit]]
	, [["wit-recursive"],"3b11681798269c148e98824cd550933a2b38d45e","relinked",[stage,C("wit-recursive-callable-packages",'...flags.slice(3), "-ldl", "-Wl,-rpath,$ORIGIN/lib"')]]
	, [["component-oracle-shop-ordinary-source","component-oracle-shop-reviewed-ir"],"2e222c54c5d2fd415cc13a46694a4704c605a7c9","relinked",[V("run-candidate-component-oracle","await runNativeCorpusLibrary("),selectWit,corpusWit]]
	, [["native-oracle-corpus"],"9fd25c0e177a9419f8e14055729727ae9b9caf72","relinked",[V("run-candidate-oracle-corpus","await runNativeCorpusLibrary("),selectC,corpusC,C("type-corpus-c-family",'BUILD_WITH_INSTALL_RPATH ON INSTALL_RPATH "$ORIGIN/lib"')]]
	, [["native-collections"],"cafe31e9ab5a58559df364e6a9d8677cc83617b4","relinked",[stage,C("native-collection-install",'const relativeFlags = flags.map')]]
	, [["journal-c","journal-cpp"],"716ea0bbc64f69dae03ce7e48ab55356c4dfbcca","loader-environment",[V("run-candidate-native-io","await runEffectConsumers("),C("native-effect-consumers",'isolated.LD_LIBRARY_PATH = join(app, "installed/lib")')]]
	, [["native-nested-ordinary-full","native-nested-reviewed-full"],"cafe31e9ab5a58559df364e6a9d8677cc83617b4","loader-environment",[{file: "scripts/run-candidate-native-nested.sh",code: "tests/helpers/nested-checked-record-native-installed-tests.mjs"},C("nested-checked-record-native-installed-tests",'LD_LIBRARY_PATH: join(installed, "lib")')]]
	, [nominal,candidate,"loader-environment",[C("nominal-primitive-subtype-native-installed-tests",'LD_LIBRARY_PATH: join(installed, "lib")')]]
	, [["native-pulse-delivery"],"3456ff5a8876f2853a178b1deeefad2f848023a2","linked-after-install",[V("run-candidate-native-delivery",'"-task-installed.mjs"'),C("c-task-installed","await exerciseInstalledCTask("),C("c-task-consumer",'await run("cc",'),C("cpp-task-installed","await rename(unpacked, prefix)"),C("cpp-task-installed","await run(cxx, ")]]
	, [["direct-proof-native"],candidate,"loader-environment",[T("direct-proof-erasure-native-installed",'LD_LIBRARY_PATH: join(installed, "lib")')]]
	, [["direct-proof-wit"],candidate,"relinked",[T("direct-proof-erasure-wit-installed","await installCopiedConsumer("),copiedWit]]
	, [["owned-wit-comparison","owned-wit-sites"],candidate,"relinked",[T("owned-checked-record-managed-packaging","await installCopiedConsumer("),copiedWit]]
	, [["owned-native-pair"],candidate,"linked-after-install",[T("owned-checked-record-native-packaging","await rename(installed, relocated)"),T("owned-checked-record-native-packaging","await runCopied(compiler,"),T("owned-checked-record-native-packaging","const run = await runCopied(executable,")]]
	, [["c-unit-callback","cpp-unit-callback"],"9fa66e8c16008f3ba1241bebf1d0bbff612a4f61","relinked",[V("replay-candidate-c-family-unit",'flags.map(x=>x===rpaths[0]?"-Wl,-rpath,$ORIGIN/lib":x)')]]
	, [["workshop-c","workshop-cpp"],"716ea0bbc64f69dae03ce7e48ab55356c4dfbcca","linked-after-install",[V("run-candidate-native-io","tests/helpers/c-host-packages.mjs"),C("c-host-packages",'await rename(staging,dest)'),C("c-host-packages",'await observe(bin,"pkg-config")'),C("c-host-packages",'await observe(join(build,"client"),"CMake")')]]
];
/**
 * Bind a source review to the recorded verifier or producer.
 *
 * @param n - Receipt basename.
 * @param verifier - Expected revision.
 * @param read - Evidence reader.
 * @param gitSource - Reader for an exact file revision.
 */
function checkReceiptRevision(n,verifier,read,gitSource)
{
	const raw=read(nominal.includes(n)?"nominal-subtype-native":n),r=JSON.parse(raw);
	if(n==="wit-delivery")
	{
		assert.equal(verifier,witDeliveryRevision);assert.deepEqual(gitSource(verifier,"docs/evidence/candidate-226b7fe8/wit-delivery.json"),raw);
		assert.equal(sha256(gitSource(verifier,"scripts/replay-candidate-wit-delivery.mjs")),r.replay);
		assert.equal(sha256(gitSource(verifier,"scripts/lib/candidate-workshop-delivery-replay.mjs")),r.helper);
		for(const kind of ["future","stream"])assert.equal(sha256(gitSource(verifier,"tests/fixtures/candidate-wit-exchange/"+kind+"-delivery.wat.in")),r.fixtures[kind]);
		return;
	}
	if(n==="wit-immediate")
	{
		assert.equal(verifier,immediateRevision);assert.deepEqual(gitSource(verifier,"docs/evidence/candidate-226b7fe8/wit-immediate.json"),raw);
		assert.equal(sha256(gitSource(verifier,"scripts/replay-candidate-wit-immediate.mjs")),r.replay);
		assert.equal(sha256(gitSource(verifier,"tests/fixtures/candidate-wit-exchange/immediate.wat.in")),r.fixture);return;
	}
	if(nominal.includes(n))
	{
		assert.equal(r.routes.find(o=>"nominal-primitive-subtype-native-"+o.route+"-"+o.mode+"-installed"===n)?.producerCommit,verifier);return;
	}
	if(n==="direct-proof-native"||n==="direct-proof-wit")
	{
		assert.equal(r.candidate,verifier);assert.deepEqual(r.routes.map(x=>x.verified.producerCommit),[verifier,verifier]);return;
	}
	if(["owned-native-pair","owned-wit-comparison","owned-wit-sites"].includes(n))
	{
		assert.equal(r.candidate,verifier);const native=n==="owned-native-pair",sites=n==="owned-wit-sites";
		const links=native?r.trials.map(t=>t.acceptance):sites?[r.parent]:r.builds.map(t=>t.acceptanceSha256);
		assert.equal(links.length,sites?1:2);
		for(const [i,digest] of links.entries())
		{
			const b=read((native?"owned-native-pair-":"owned-wit-")+["first","second"][i]);
			assert.equal(sha256(b),digest);const {producer}=JSON.parse(b);
			assert.deepEqual([producer.lane,producer.producerCommit],[native?"native":"wit",verifier]);
		}
		return;
	}
	if(n==="c-unit-callback"||n==="cpp-unit-callback")
	{
		// These callers were compiled by the local replay, not the earlier hosted package producer.
		assert.equal(r.candidate,candidate);assert.deepEqual(gitSource(verifier,"docs/evidence/candidate-226b7fe8/"+n+".json"),raw);return;
	}
	assert.equal(r.verifier??r.comparison?.verifier??r.routes?.["ordinary-source"]?.group?.verifier,verifier,n);
}
/**
 * Join exact installed rows to their launcher evidence.
 *
 * @param rows - Candidate matrix.
 * @param read - Evidence reader.
 * @param gitSource - Reader for an exact file revision.
 */
export function systemDeploymentAudit(rows,read,gitSource)
{
	const control=defaultSystemDeployment(read("systems-link-audit")),byEvidence=new Map(),groups={},profiles={};
	const qualified=new Map(),ledger=JSON.parse(read("ledger"));
	assert.equal(addWitMeterCells(qualified,ledger,read),2);
	assert.equal(addWitExchangeCells(qualified,ledger,read),8);
	assert.equal(addWitImmediateCells(qualified,ledger,read),6);
	assert.equal(addWitDeliveryCells(qualified,ledger,read),6);
	const supplemental=new Map();
	const supplements=[
		["wit-choose-deployment",readChooseDeployment(read)]
		, ["wit-pair-deployment",readPairDeployment(read)]
		, ["wit-scalar-deployment",readScalarDeployment(read)]
		, ["wit-uint32-deployment",readU32Deployment(read)]
		, ["wit-callback-deployment",readWitCallbackDeployment(read)]
		, ...["wit-closure-deployment","wit-uint64-deployment"].map(name=>[name,readWitReturnDeployment(name,read)])
	];
	for(const [name,ids] of supplements)
	{
		for(const id of ids)
		{
			assert.ok(!qualified.has(id)&&!supplemental.has(id),id);
			supplemental.set(id,name);
		}
	}
	const sources=new Map();
	for(const [names,verifier,kind,refs] of entries)
	{
		const locations=refs.map(ref=>{
			const revision=ref.candidate?candidate:verifier,key=revision+":"+ref.file;
			if(!sources.has(key))sources.set(key,gitSource(revision,ref.file).toString().split("\n"));
			const line=sources.get(key).findIndex(s=>s.includes(ref.code))+1;assert.ok(line,key+" missing "+ref.code);
			return {revision,file: ref.file,line};
		});
		for(const n of names)
		{
			checkReceiptRevision(n,verifier,read,gitSource);assert.ok(!byEvidence.has(n));byEvidence.set(n,{sourceRevision: verifier,kind,locations});
		}
	}
	for(const h of hosts)profiles[h]={observed: 0,relocatedShippedLauncher: 0,onlyReviewedNonqualifyingWitnesses: 0,hasUnreviewedWitness: 0};
	const seen=new Set();for(const row of rows)
	{
		if(!hosts.includes(row.profile)||row.requirement==="reviewed-exclusion"||!row.candidateSlices.length)continue;
		assert.ok(!seen.has(row.id),row.id);seen.add(row.id);
		const profile=profiles[row.profile];profile.observed++;
		const names=new Set(row.candidateSlices.map(s=>s.evidence));let allReviewed=true,hasLauncher=false;
		for(const n of names)
		{
			const review=byEvidence.get(n);if(!review)allReviewed=false;
			if(review?.kind===shippedLauncher)
			{assert.equal(qualified.get(row.id)?.evidence,n);hasLauncher=true;}
			const group=groups[n]??={...(review??{kind: "unreviewed"}),positions: 0};group.positions++;
		}
		if(hasLauncher||supplemental.has(row.id))profile.relocatedShippedLauncher++;
		else if(allReviewed)profile.onlyReviewedNonqualifyingWitnesses++;else profile.hasUnreviewedWitness++;
	}
	for(const n of byEvidence.keys())assert.ok(groups[n]?.positions,"Unused deployment review: "+n);
	for(const id of supplemental.keys())assert.ok(seen.has(id),"No original installed row: "+id);
	assert.equal(profiles["wit-wasi"].relocatedShippedLauncher,qualified.size+supplemental.size);
	const defaultWitnessById=Object.fromEntries([...qualified].map(([id,q])=>[id,q.evidence]));
	for(const [id,name] of supplemental)defaultWitnessById[id]=name;
	const source=read("native-oracle-corpus"),probe=read("native-oracle-deployment");
	assert.equal(sha256(source),ledger.nativeOracle.sha256);assert.equal(sha256(probe),ledger.nativeOracle.deploymentSha256);
	const oracle=oracleDeploymentVerdict(JSON.parse(source),JSON.parse(probe));
	const nativeCallbacks=frozenCallbackMoves(read,ledger,rows,defaultWitnessById);
	return {candidate,defaultDeployment: control,installTree: installedSystemDeployment(read("systems-cmake-install")),cursorInvestigation: cursorDeployment(read("wit-cursors-local")),dials: frozenDialsFinding(read("wit-dials-deployment")),nativeDials: frozenNativeDials(read("native-dials-deployment")),oracle,nativeCallbacks,witSdk: frozenWitSdkMoves(read,ledger),profiles,groups,defaultWitnessById};
}
