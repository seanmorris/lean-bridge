/** @file Inspect actual wheels rather than inferring the cursor API from the project configuration. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {checkImmediatePythonSites} from "./candidate-python-immediate.mjs";
/**
 * Open the original immediate-operation wheel pair for one Python version.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param floor - Minimum supported Python version under test.
 */
export async function inspectImmediateWheels(dir,route,floor)
{
	return inspectPythonHostWheels(dir,route,floor,{profile: "native-python-io-v1",name: "lean-counting",version: "1.0.0",checkSites: checkImmediatePythonSites});
}
/**
 * Check both complete wheel RECORDs and bind the public IR and native binary to the package set.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param floor - Minimum supported Python version under test.
 * @param expected - Expected release or application observations.
 */
export async function inspectPythonHostWheels(dir,route,floor,expected)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.ok(["311","312"].includes(floor));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.deepEqual(result.profiles,[expected.profile]);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
	const packs={};let sites,review,elaboration;
	const runtime=receipt.packages.find(p=>p.role==="runtime");
	for(const p of [runtime,receipt.packages.find(p=>p.role==="component")])
	{
		const main=p.role==="component",name=main?expected.name:"lean-bridge-host-runtime",mod=name.replaceAll("-","_"),tag=main?"cp"+floor+"-cp"+floor+"-linux_x86_64":"py3-none-linux_x86_64";
		assert.deepEqual([p.name,p.target,p.runtimeDelivery,p.requires],[name,"pypi",main?"dependency":"provided",main?[{ecosystem: "pypi",name: runtime.name,version: runtime.version}]:[]]);
		assert.equal(p.artifacts.length,1);const [a]=p.artifacts;assert.equal(a.path,"archives/"+mod+"-"+p.version+"-"+tag+".whl");
		const raw=await readFile(join(dir,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);const files=readClosedPackageZip(raw),dist=mod+"-"+p.version+".dist-info";
		const text=n=>{assert.ok(files.has(n),n);return files.get(n).toString();},meta=text(dist+"/METADATA");
		assert.deepEqual(meta.split("\n").filter(s=>s.startsWith("Requires-Dist: ")),main?["Requires-Dist: lean-bridge-host-runtime (=="+runtime.version+")"]:[]);
		const record=text(dist+"/RECORD").split(/\r?\n/u).filter(Boolean),recordEntries=Array.from(files,([n,b])=>n===dist+"/RECORD"?n+",,":n+",sha256="+Buffer.from(sha256(b),"hex").toString("base64url")+","+b.length);
		assert.deepEqual(record.sort(),recordEntries.sort());assert.ok(text(dist+"/WHEEL").includes("Tag: "+tag));
		if(main)
		{
			assert.equal(p.version,expected.version);const api=await readFile(join(dir,"binding-ir.json")),ev=await readFile(join(dir,"host-export-evidence.json"));
			assert.deepEqual(files.get(mod+"/binding-ir.json"),api);assert.deepEqual(files.get(mod+"/elaboration.json"),ev);
			const ir=JSON.parse(api),e=JSON.parse(ev),m=JSON.parse(text(mod+"/host-component.json"));assert.equal(api.toString(),canonicalJson(ir));assert.equal(ev.toString(),canonicalJson(e));review=sha256(api);elaboration=sha256(ev);
			assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256],[receipt.source.treeSha256,route==="ordinary"?null:review]);sites=expected.checkSites(ir,e);
			assert.deepEqual([m.tag,m.bindingIrSha256,m.runtimePackageVersion,m.runtimeIdentity],[tag,hostPublicHash(ir),runtime.version,p.runtimeIdentity]);
			assert.deepEqual([receipt.profiles[0].bindingIrSha256,receipt.profiles[0].runtimeIdentity],[m.bindingIrSha256,m.runtimeIdentity]);
			assert.equal(sha256(files.get(mod+"/"+m.binary)),m.binarySha256);
		}
		const payload=Object.fromEntries(Array.from(files,([n,b])=>[n,sha256(b)]).filter(([n])=>n!==dist+"/RECORD"));
		packs[p.role]={name,version: p.version,artifact: a,runtime: p.runtimeIdentity,record: sha256(text(dist+"/RECORD")),payload};
	}
	return {fact: {receipt: result.receiptSha256,tree: receipt.source.treeSha256,review,elaboration,packs,sites},packages: receipt.packages};
}
