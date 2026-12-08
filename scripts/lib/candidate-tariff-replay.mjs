/** @file Independently inspect the compiled Tariff and execute JS and strict TypeScript from its local release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {readVerifiedOwnedJavaScriptWasmComponent} from "../../src/build/javascript-wasm-owned-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkStagedQuoteIdentities,prepareStagedQuoteProject} from "../../tests/helpers/staged-quote-project.mjs";
import {checkTariffBrowser,checkTariffReport,tariffContract,tariffFiles} from "./candidate-tariff.mjs";

const json=async p=>JSON.parse(await readFile(p)),sum=async p=>sha256(await readFile(p)),engines=["chromium","firefox","webkit"];
/**
 * Verify each engine separately; a Chromium success is not a Firefox or WebKit run.
 *
 * @param rows - Engine launch results and version identities.
 */
export function checkTariffEngines(rows)
{
	assert.deepEqual(Object.keys(rows).sort(),engines);
	for(const {version,observations} of Object.values(rows))
	{assert.match(version,/^\d+(?:\.\d+)+$/u);checkTariffBrowser(observations);}
}

/**
 * Reconstruct source inputs and authenticate the complete compiler evidence inside the delivered tarball.
 *
 * @param dir - One hosted pass with source, verified handoff, release and consumer outputs.
 * @param route - Selected author configuration.
 * @param sources - Pinned client digests.
 * @param scratch - Fresh replay directory.
 */
export async function inspectTariffPass(dir,route,sources,scratch)
{
	const {report,contract,engines: browserRuns}=await json(join(dir,"consumers.json"));
	checkTariffReport(report,sources);checkTariffEngines(browserRuns);assert.equal(report.route,route);
	const handoff=join(dir,"handoff"),receipt=await json(join(handoff,"package-set-receipt.json"));
	const release=await json(join(dir,"release.json"));assert.equal(release.backend,"pinned-author-sdk");assert.deepEqual(release.packages,receipt.packages);
	const original=join(scratch,"source");await prepareStagedQuoteProject(original,route,"npm");
	const actual=join(dir,"source"),files=(await readdir(original)).sort();
	assert.deepEqual((await readdir(actual)).sort(),files);for(const name of files) assert.deepEqual(await readFile(join(actual,name)),await readFile(join(original,name)));
	const {sourceTreeSha256}=await inspectLeanProject(original);
	assert.deepEqual([receipt.source.treeSha256,release.source.treeSha256],[sourceTreeSha256,sourceTreeSha256]);
	const checked=await inspectTariffHandoff(handoff,report,route,sourceTreeSha256,scratch);
	assert.deepEqual(contract,checked.contract);
	return {...checked,report: sha256(canonicalJson(report)),browsers: sha256(canonicalJson(browserRuns)),engines: browserRuns};
}

/**
 * Open both npm archives and run the compiler's own closed-inventory checker over the package metadata.
 *
 * @param handoff - Installed package set.
 * @param report - Published consumer observations.
 * @param route - Ordinary or reviewed release.
 * @param sourceTreeSha256 - Independently reconstructed input tree hash.
 * @param scratch - Fresh root for compiler metadata.
 */
export async function inspectTariffHandoff(handoff,report,route,sourceTreeSha256,scratch)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(receipt.source.treeSha256,sourceTreeSha256);assert.equal(report.route,route);
	assert.equal(report.receiptSha256,result.receiptSha256);assert.equal(result.archives,2);
	const pkgs=receipt.packages;assert.deepEqual(pkgs.map(p=>p.role).sort(),["component","runtime"]);
	const app=pkgs.find(p=>p.role==="component"),rt=pkgs.find(p=>p.role==="runtime");
	assert.deepEqual([app.name,rt.name,app.version],["@example/tariff-quotes","@lean-bridge/runtime","1.0.0"]);
	for(const p of pkgs)
	{assert.equal(p.artifacts.length,1);assert.deepEqual([p.ecosystem,p.target,p.profile],["npm","npm","javascript-wasm-owned-v1"]);}
	assert.deepEqual(app.requires,[{ecosystem: "npm",name: rt.name,version: rt.version}]);assert.equal(app.runtimeIdentity,rt.runtimeIdentity);
	assert.deepEqual(report.archives,pkgs.map(p=>p.artifacts[0]));
	const unpack=async p=>readClosedPackageTarGz(await readFile(join(handoff,p.artifacts[0].path)),{root: "package",maxInput: 16<<20,maxBytes: 32<<20});
	const component=await unpack(app),runtime=await unpack(rt),prefix="metadata/compiler/",metadata=join(scratch,"compiler");
	for(const [path,data] of component) if(path.startsWith(prefix))
	{const dest=join(metadata,path.slice(prefix.length));await mkdir(dirname(dest),{recursive: true});await writeFile(dest,data,{flag: "wx"});}
	const verified=await readVerifiedOwnedJavaScriptWasmComponent(metadata);
	const {model,receipt: compiler}=verified,ir=JSON.parse(component.get(prefix+"binding-ir.json"));
	const identity=checkStagedQuoteIdentities(model,ir,receipt.profiles[0],route);assert.equal(receipt.profiles.length,1);
	const contract=tariffContract(ir);
	assert.deepEqual([report.bindingIrSha256,report.reviewedSourceSha256],[identity.bindingIrSha256,identity.reviewedSourceSha256]);
	const manifest=JSON.parse(component.get("package.json"));assert.deepEqual(manifest.dependencies,{[rt.name]: rt.version});assert.ok(!manifest.scripts);
	assert.deepEqual([manifest.leanBridge.componentIdentitySha256,manifest.leanBridge.runtimeIdentity,compiler.sourceIdentity.sourceTreeSha256],[verified.identity,rt.runtimeIdentity,sourceTreeSha256]);
	const side=sha256(component.get("internal/component.so.wasm")),main=sha256(runtime.get("internal/main.wasm"));assert.equal(side,compiler.wasmLibrary.sha256);
	assert.deepEqual(report.installedBytes,[side,main].sort());
	return {route,sourceTree: sourceTreeSha256,receipt: report.receiptSha256,binding: identity.bindingIrSha256,reviewed: identity.reviewedSourceSha256,component: app.artifacts[0].sha256,runtime: rt.artifacts[0].sha256,runtimeIdentity: rt.runtimeIdentity,core: side,main,identity: verified.identity,declarations: sha256(component.get("index.d.ts")),contract};
}

/**
 * Reinstall from the exact first pass outside the publisher. Run the candidate's
 * original JS and emitted TS again after moving the entire offline installation.
 *
 * @param handoff - Exact verified package set.
 * @param report - The original observations for those packages.
 * @param cwd - Pinned candidate checkout, with the locked downstream TypeScript tools.
 * @param toolchain - Original compiler digest.
 */
export async function replayTariffConsumers(handoff,report,cwd,toolchain)
{
	const {receipt: {packages},result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,report.receiptSha256);
	const scratch=await mkdtemp(join(tmpdir(),"lb-tariff-replay-")),app=join(scratch,"installed"),moved=join(scratch,"relocated");
	const req=createRequire(join(cwd,"package.json")),ts=req.resolve("typescript/bin/tsc");
	assert.equal(await sum(req.resolve("typescript/lib/_tsc.js")),toolchain.compiler);assert.equal(req("typescript/package.json").version,toolchain.typescript);
	try
	{
		await mkdir(app);await writeFile(join(app,"package.json"),'{"private":true,"type":"module"}');
		execFileSync("npm",["install","--offline","--ignore-scripts","--no-fund","--no-audit","--cache",join(scratch,"empty-cache"),...packages.map(p=>join(handoff,p.artifacts[0].path))],{cwd: app,env: {...process.env,npm_config_offline: "true"}});
		for(const [name,path] of Object.entries(tariffFiles)) if(!["page.mjs","worker.mjs"].includes(name)) await copyFile(join(cwd,"tests/fixtures",path),join(app,name));
		await writeFile(join(app,"tsconfig.json"),JSON.stringify({files: ["typed.mts"],compilerOptions: {strict: true,module: "NodeNext",target: "ES2022",types: [],lib: ["ES2024","DOM"]}}));
		const run=(path,...args)=>execFileSync(process.execPath,args,{cwd: path,env: {PATH: "/no-author-tools",LANG: "C.UTF-8",TMPDIR: scratch}}).toString();
		run(app,ts,"-p","tsconfig.json");const emitted=await sum(join(app,"typed.mjs"));
		const call=path=>{const node=JSON.parse(run(path,"--input-type=module","-e",'import {exercise} from "./calls.mjs"; console.log(JSON.stringify(exercise(false)))'));
			const typed=JSON.parse(run(path,"typed.mjs"));assert.deepEqual([node,typed],[report.node,report.typescript]);return {node,typed};};
		const installed=call(app);await rename(app,moved);assert.deepEqual(call(moved),installed);
		return {emitted,relocated: true,...installed};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
