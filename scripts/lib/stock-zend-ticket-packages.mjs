/** @file Inspect complete owned wasm32 handoffs without fabricating historical compiler returns or installed executions. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {inspectWasmArchiveMembers} from "./candidate-php-wasm-installed.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {assertTrialNames,readTrialJson as read} from "./candidate-trial-handoff.mjs";
import {checkZendTicketModel,checkZendTicketBuild,zendTicketInputPins} from "./repaired-zend-ticket-build.mjs";
import {repairedTicketProducer} from "./stock-zend-ticket-origin.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: b.length,sha256: sha256(b)}),passes=["first","second"];

/**
 * Derive an explicitly labelled independent inspection from actual closed archives, not a purported old package-set output.
 *
 * @param handoff - Portable receipt, sidecar and exactly three original archives.
 * @param route - Full ordinary or reviewed author.
 * @param inputs - Immutable full source and model contract.
 */
export async function inspectTicketHandoff(handoff,route,inputs)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),all={},files={},archives={},coordinates={},locks={};assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);for(const pkg of receipt.packages)
	{
		assert.deepEqual([pkg.target,pkg.profile,pkg.artifacts.length],["php-wasm","php-wasm-copied-v1",1]);const [a]=pkg.artifacts,raw=await readFile(join(handoff,a.path));assert.deepEqual(identity(raw),{bytes: a.bytes,sha256: a.sha256});archives[pkg.role]=a;coordinates[pkg.role]={name: pkg.name,version: pkg.version};locks[pkg.role]=pkg.role==="api"?createHash("sha1").update(raw).digest("hex"):"sha512-"+createHash("sha512").update(raw).digest("base64");files["archives/"+a.path.split("/").at(-1)]=identity(raw);all[pkg.role]=pkg.role==="api"?readClosedPackageZip(raw):readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});const prefix=pkg.role==="api"?"composer":pkg.role+"/package";for(const [path,bytes]of all[pkg.role])files[prefix+"/"+path]=identity(bytes);
	}assert.deepEqual(coordinates.component,zendTicketInputPins().authors[route].config.targets["php-wasm"].npm);assert.deepEqual(coordinates.api,zendTicketInputPins().authors[route].config.targets["php-wasm"].composer);const modelRaw=all.component.get("compiled/model.json"),model=JSON.parse(modelRaw),component=JSON.parse(all.component.get("compiled/php-wasm-component.json")),runtime=JSON.parse(all.runtime.get("compiled/runtime.json")),inventory=JSON.parse(all.component.get("compiled/artifacts.json")),metadata=JSON.parse(all.component.get("compiled/metadata.json")),basis=JSON.parse(all.runtime.get("runtime-identity.json")),loader=sha256(all.runtime.get("runtime-identity.json")),contract=checkZendTicketModel(model,route,inputs);assert.deepEqual(modelRaw,Buffer.from(canonicalJson(model)));assert.equal(model.bindingIrSha256,sha256(canonicalizeJsonValue(model.bindingIr)));assert.equal(component.metadataSha256,hash(metadata));assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual([basis.runtimeIdentity,receipt.source.treeSha256],[hash(runtime),zendTicketInputPins().authors[route].tree]);assert.deepEqual(receipt.profiles,[{id: "php-wasm-copied-v1",bindingIrSha256: model.bindingIrSha256,runtimeIdentity: hash(runtime)}]);for(const pkg of receipt.packages)assert.equal(pkg.runtimeIdentity,hash(runtime));const opened=inspectWasmArchiveMembers(all,{packages: receipt.packages,modelSha256: hash(model),bindingIrSha256: model.bindingIrSha256},{npmSettings: coordinates.component,composerSettings: coordinates.api,componentIdentity: hash(component),runtimeIdentity: hash(runtime),loaderIdentity: loader});assert.deepEqual(opened.modelRaw,modelRaw);for(const [path,id]of Object.entries(inventory.files))
	{const raw=all.component.get("compiled/"+path);assert.ok(raw,path);assert.deepEqual(identity(raw),id,path);}assert.deepEqual(inventory.files[component.library],component.wasmLibrary);assert.equal(JSON.parse(all.runtime.get("package.json")).leanBridge.loaderIdentity,loader);assert.equal(coordinates.runtime.version,"0.0.0-copied1."+loader);const {generateCompiledPhpWasmOwned}=await inputs.load("src/build/php-wasm-owned-component.mjs"),{generateOwnedPhpWasmLeanAdapters}=await inputs.load("src/build/php-wasm-owned-model.mjs"),generated=generateCompiledPhpWasmOwned(model,metadata,generateOwnedPhpWasmLeanAdapters(model)),php=generated.files,names=Object.keys(php).filter(n=>n.startsWith("src/")&&n.endsWith(".php")).sort();for(const [members,prefix]of [[all.api,""],[all.component,"compiled/"]])
	{
		assert.deepEqual([...members.keys()].filter(n=>n.startsWith(prefix+"src/")&&n.endsWith(".php")).map(n=>n.slice(prefix.length)).sort(),names);for(const path of names)assert.deepEqual(members.get(prefix+path),Buffer.from(php[path]),path);
	}for(const [path,bytes]of Object.entries(generated.files))assert.deepEqual(all.component.get("compiled/"+path),Buffer.from(bytes),path);const release={sourceTree: receipt.source.treeSha256,binding: model.bindingIrSha256,model: hash(model),receipt: result.receiptSha256,archives,contract},packages={coordinates,archives: Object.fromEntries(Object.entries(archives).map(([role,a])=>[role,a.sha256])),locks,component: hash(component),runtime: hash(runtime),loader,libs: opened.libs,fileSet: hash(files),api: sha256(all.api.get("src/Api.php"))};return {receipt,release,packages,compiled: {model,component,runtime,inventory,metadata},inspection: {scope: "independent-closed-ticket-archive-inspection",files}};
}

/**
 * Join original project bytes, actual historical build summaries and named-install reports to all four accepted cold packages.
 *
 * @param root - Authenticated original producer archive.
 * @param route - Full ordinary or reviewed author.
 * @param inputs - Full immutable original author.
 * @param history - Independently accepted original receipt.
 */
export async function openOriginalTicket(root,route,inputs,history)
{
	const old=history.routes[route],observations=[],compiled=[],inspections=[],author=await inputs.prepare(route),projectFiles={};try
	{
		for(const path of await nativeArtifactPaths(author.projectRoot))projectFiles[path]=await readFile(join(author.projectRoot,path));
	}finally
	{await author.cleanup();}let first;for(const pass of passes)
	{
		const base=join(root,pass+"-"+route),project=join(base,"project");await assertTrialNames(project,Object.keys(projectFiles));for(const [path,bytes]of Object.entries(projectFiles))assert.deepEqual(await readFile(join(project,path)),bytes);const opened=await inspectTicketHandoff(join(base,"release"),route,inputs),{release,packages}=opened,build=await read(join(base,"build.json")),installed=await read(join(root,"named-"+pass+"-"+route+".json"));assert.deepEqual(build,{candidate: history.candidate,route,source: old.source,tree: release.sourceTree,receipt: release.receipt,archives: packages.archives});for(const key of ["candidate","route","tree","receipt","archives"])assert.deepEqual(installed[key],build[key]);assert.equal(hash(installed),old.installed);assert.deepEqual(installed,JSON.parse(await readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-ticket-install-"+route+".json",import.meta.url))));for(const [key,value]of Object.entries({model: release.model,binding: release.binding,wasm: opened.compiled.component.wasmLibrary.sha256,loader: packages.loader,runtime: packages.runtime,receipt: release.receipt,tree: release.sourceTree,archives: packages.archives}))assert.deepEqual(value,old[key]);const current={release,packages,inspection: opened.inspection};if(first)assert.deepEqual(current,first);else first=current;observations.push({pass,project: Object.fromEntries(Object.entries(projectFiles).map(([p,b])=>[p,sha256(b)])),build,installed});compiled.push(opened.compiled);inspections.push(opened.inspection);
	}assert.deepEqual(compiled[0],compiled[1]);return {...first,original: {observations,compiled,inspections}};
}

/**
 * Reopen genuine complete repaired compiler output and both actual handoffs before permitting stock installation.
 *
 * @param root - Authenticated repaired route upload.
 * @param route - Ordinary or reviewed author.
 * @param inputs - Real source/dependency capture and full contract.
 * @param origin - Terminal first-attempt hosted producer authority.
 * @param roots - Global disjoint author/output identities.
 */
export async function openRepairedTicket(root,route,inputs,origin,roots)
{
	await assertTrialNames(root,["group.json","first","second"]);const builds=[];let first;for(const pass of passes)
	{
		const dir=join(root,pass);await assertTrialNames(dir,["data.json","capture.json","returned.json","handoff"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json")),returned=await read(join(dir,"returned.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);checkZendTicketBuild(capture,data,inputs,roots);assert.deepEqual(returned,{...data.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),capture.output);const opened=await inspectTicketHandoff(join(dir,"handoff"),route,inputs);assert.deepEqual(opened.receipt,data.receipt);assert.deepEqual(opened.compiled,{model: data.model,component: data.component,runtime: data.runtime,inventory: data.inventory,metadata: data.metadata});assert.deepEqual(opened.inspection.files,data.packageSet.files);assert.deepEqual([opened.packages.loader,opened.packages.component,opened.packages.runtime],[data.packageSet.loaderIdentity,data.packageSet.componentIdentity,data.packageSet.runtimeIdentity]);const current={release: opened.release,packages: opened.packages,inspection: opened.inspection};if(first)assert.deepEqual(current,first);else first=current;builds.push({data,capture,returned});
	}assert.deepEqual(builds[0].data,builds[1].data);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: repairedTicketProducer.verifier,suite: "ticket",route,sources: inputs.sources,trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});assert.deepEqual(group.trials.map(t=>t.data),origin.builds.ticket[route]);return {...first,builds,group};
}
