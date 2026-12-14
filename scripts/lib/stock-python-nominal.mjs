/** @file Reopen the complete embedded-runtime nominal wheel and regenerate its copied-value Python interface. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {generateCopiedPythonPackage} from "../../src/backends/python/copied-values.mjs";
import {nominalPrimitiveSubtypePythonNativeEvidence} from "../../tests/helpers/nominal-primitive-subtype-python-wheel.mjs";
import {openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {checkPythonNominalModel,pythonNominalPins,pythonNominalRuntime} from "./python-nominal-contract.mjs";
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
