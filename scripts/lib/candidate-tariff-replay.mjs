/** @file Independently inspect the compiled Tariff and execute JS and strict TypeScript from its local release. */
import assert from "node:assert/strict";
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {readVerifiedOwnedJavaScriptWasmComponent} from "../../src/build/javascript-wasm-owned-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkStagedQuoteIdentities,prepareStagedQuoteProject} from "../../tests/helpers/staged-quote-project.mjs";
import {checkTariffBrowser,checkTariffReport,tariffContract,tariffFiles} from "./candidate-tariff.mjs";
import {replayFiveConsumers} from "./candidate-five-replay.mjs";

const json=async p=>JSON.parse(await readFile(p)),engines=["chromium","firefox","webkit"];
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
 * Reinstall Tariff with its immutable caller and run it again after moving the installation.
 *
 * @param handoff - Archived package set.
 * @param report - Original installed observations.
 * @param cwd - Candidate checkout with locked tools.
 * @param toolchain - Original TypeScript compiler identity.
 */
export const replayTariffConsumers=(handoff,report,cwd,toolchain)=>replayFiveConsumers(handoff,report,cwd,toolchain,tariffFiles);
