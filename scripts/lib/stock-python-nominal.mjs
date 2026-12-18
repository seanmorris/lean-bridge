/** @file Reopen the complete embedded-runtime nominal wheel and regenerate its copied-value Python interface. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {generateCopiedPythonPackage} from "../../src/backends/python/copied-values.mjs";
import {nominalPrimitiveSubtypePythonNativeEvidence} from "../../tests/helpers/nominal-primitive-subtype-python-wheel.mjs";
import {openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {checkPythonNominalModel,pythonNominalPins,pythonNominalRuntime} from "./python-nominal-contract.mjs";
import {pythonJournalStockTools} from "./stock-python-journal.mjs";
import {pythonNominalChecks,pythonNominalOutputs} from "./python-nominal-observations.mjs";
export const pythonNominalCallers={consumer: "70549c817badd62a4945676c0cc042112d63c5c2eb4f0c719e749e0515ff204b",boundary: "19856ce915db1db1c99c5d48601f736ee931277a741354dd315b9050581544de",observe: "91671dfdda956c1a41ea748763d10397591f38f3f15a695267a9c83800e5370b"};
/**
 * Verify all shipped members, public sources and four native providers without importing or executing the wheel.
 *
 * @param handoff - Original exact package-set handoff.
 * @param data - Actual source configuration, compiler model and package receipt.
 * @param route - Ordinary or independently reviewed author route.
 */
export async function openStockPythonNominal(handoff,data,route)
{
	const {configuration,model,receipt}=data,pin=pythonNominalPins[route],hash=v=>sha256(canonicalJson(v));checkPythonNominalModel(model,route);assert.equal(hash(configuration),pin.config);assert.equal(hash(receipt),pin.receipt);assert.equal(receipt.packages.length,1);const p=receipt.packages[0];assert.deepEqual(p.artifacts,[pin.archive]);const {members,base,embedded,inner}=await openPortableRelease(handoff,p,"nominalprimitivesubtypes","lean_nominalprimitivesubtypes","lean-bridge-ordinary-python-package"),json=path=>{const raw=members.get(base+path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};assert.deepEqual(json("component/model.json"),model);assert.deepEqual(json("component/binding-ir.json"),model.bindingIr);assert.deepEqual(embedded.sourceIdentity,model.sourceIdentity);const component=json("component/native-component.json"),adapter=json("native-c-adapter.json"),runtime=json("runtime.json"),evidence=nominalPrimitiveSubtypePythonNativeEvidence(embedded,component,adapter,runtime);assert.equal(hash(component),pin.component);assert.equal(hash(runtime),pythonNominalRuntime);assert.equal(p.runtimeIdentity,pythonNominalRuntime);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);for(const [path,source] of Object.entries(generateCopiedPythonPackage(model.bindingIr,evidence)))
	{const name=path.startsWith("lean_nominalprimitivesubtypes/")?path:base+path;assert.equal(members.get(name).toString(),source,name);}const native="lean_nominalprimitivesubtypes/native/linux-x64/";assert.equal(Object.keys(evidence.libraries).length,4);for(const [name,digest] of Object.entries(evidence.libraries))
	{const raw=members.get(native+name);assert.equal(sha256(raw),digest);assert.deepEqual([...raw.subarray(0,6)],[127,69,76,70,2,1]);assert.equal(raw.readUInt16LE(18),62);}const metadata=members.get("nominalprimitivesubtypes-1.0.0.dist-info/METADATA").toString();assert.match(metadata,/^Requires-Python: >=3\.11$/mu);assert.doesNotMatch(metadata,/^Requires-Dist:/mu);return {facts: {archive: pin.archive,model: pin.model,binding: pin.binding,tree: pin.tree,inner,component: pin.component,runtime: pythonNominalRuntime,libraries: evidence.libraries},files: Object.fromEntries([...members].map(([path,b])=>[path,{bytes: b.length,sha256: sha256(b)}]))};
}
/**
 * Reconstruct the complete installed namespace, including pip's added metadata and regenerated RECORD bytes.
 *
 * @param opened - Independently reopened full original wheel.
 */
export function pythonNominalInstalledFiles(opened)
{
	const files={...opened.files},record="nominalprimitivesubtypes-1.0.0.dist-info/RECORD";assert.ok(Object.hasOwn(files,record));assert.equal(Object.keys(files).filter(p=>p.endsWith(".dist-info/RECORD")).length,1);files[record.replace(/RECORD$/u,"INSTALLER")]={bytes: 4,sha256: sha256("pip\n")};files[record.replace(/RECORD$/u,"REQUESTED")]={bytes: 0,sha256: sha256("")};const text=Object.keys(files).sort().map(n=>n===record?n+",,":n+",sha256="+Buffer.from(files[n].sha256,"hex").toString("base64url")+","+files[n].bytes).join("\r\n")+"\r\n";files[record]={bytes: Buffer.byteLength(text),sha256: sha256(text)};return files;
}
/**
 * Require both pinned stock executables, automatic embedded runtime delivery, all original/boundary calls and relocation.
 *
 * @param stock - Actual isolated installer and runtime observations.
 * @param opened - Independently reopened full wheel and four native providers.
 * @param route - Ordinary or independently reviewed full author.
 */
export function checkStockPythonNominal(stock,opened,route)
{
	const pin=pythonNominalPins[route];assert.ok(pin);const item={name: "nominalprimitivesubtypes",version: "1.0.0",file: pin.archive.path.slice(9),sha256: pin.archive.sha256,requested: true},libraries=Object.fromEntries(Object.entries(opened.facts.libraries).map(([n,h])=>["lean_nominalprimitivesubtypes/native/linux-x64/"+n,h])),floors=[];for(const abi of ["311","312"])
	{
		const tools=pythonJournalStockTools[abi],programs=Object.fromEntries(["consumer","boundary"].map(id=>[id,{caller: pythonNominalCallers[id],stdout: pythonNominalOutputs[id],observed: {libraries,python: tools.python,pythonLinkage: "static-executable",pythonLibrary: null,api: "lean_nominalprimitivesubtypes/__init__.py",runtime: "embedded",checks: pythonNominalChecks[id]}}]));floors.push({abi,version: abi==="311"?"Python 3.11.18":"Python 3.12.16",...tools,pip: "26.3.1",requested: ["nominalprimitivesubtypes==1.0.0"],selected: [item],files: pythonNominalInstalledFiles(opened),sourceRemoved: true,observations: {installed: programs,relocated: programs}});
	}assert.deepEqual(stock,{image: "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",route,callers: pythonNominalCallers,archives: [item],floors});return stock;
}
