/** @file Inspect the distributed Composer payload itself, including every native shared library. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {phpWorkerProfile,phpWorkerSites} from "./candidate-php-worker-contract.mjs";
/**
 * Open the PHP worker handoff for one author route.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function phpWorkerArchive(dir,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
	assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.profile,pkg.role,pkg.runtimeDelivery],["lean-bridge/workshop","1.0.0","php-native",phpWorkerProfile,"component","embedded"]);
	assert.equal(pkg.artifacts.length,1);const [archive]=pkg.artifacts;
	const file=await readFile(join(dir,archive.path));assert.deepEqual([file.length,sha256(file)],[archive.bytes,archive.sha256]);
	const files=readClosedPackageZip(file),json=path=>JSON.parse(files.get(path));
	const api=await readFile(join(dir,"binding-ir.json")),ev=await readFile(join(dir,"host-export-evidence.json")),e=JSON.parse(ev);
	assert.deepEqual(files.get("lean-bridge/binding-ir.json"),api);assert.deepEqual(files.get("lean-bridge/elaboration.json"),ev);
	assert.equal(e.reviewedSourceSha256,route==="ordinary"?null:sha256(api));
	const sites=phpWorkerSites(JSON.parse(api),e),manifestPath="lean-bridge/package-receipt.json",m=json(manifestPath),meta=json("composer.json");
	assert.deepEqual([m.sourceTreeSha256,e.sourceTreeSha256,m.profile,m.name,m.runtimeIdentity,m.bindingIrSha256],[receipt.source.treeSha256,receipt.source.treeSha256,phpWorkerProfile,pkg.name,pkg.runtimeIdentity,receipt.profiles[0].bindingIrSha256]);
	assert.deepEqual([meta.name,meta.version,meta.require],[pkg.name,pkg.version,{"amphp/amp": "^3.1","brick/math": "1.0.0","ext-ffi": "*",php: ">=8.2 <9","revolt/event-loop": "^1.0"}]);
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),manifestPath].sort());
	for(const [path,{bytes,sha256: id}] of Object.entries(m.files))
	{const data=files.get(path);assert.equal(data.length,bytes);assert.equal(sha256(data),id,path);}
	for(const [name,id] of Object.entries(m.libraries))assert.equal(m.files["native/linux-x64/"+name].sha256,id);
	assert.ok(Object.hasOwn(m.libraries,"liblb_php_host_"+m.componentIdentity+".so"));
	assert.ok(Object.hasOwn(m.libraries,"liblb_php_host_domain_"+m.runtimeIdentity+".so"));
	for(const k of ["libleanshared.so","liblean_bridge_native.so"])assert.ok(Object.hasOwn(m.libraries,k));
	assert.equal(Object.keys(m.libraries).filter(k=>/^liblb_task_resources_[a-f0-9]{64}\.so$/u.test(k)).length,1);
	const hashes=Object.fromEntries(["src/Api.php","src/Internal/HostTaskObjects.php","src/Internal/HostTasks.php","src/Internal/Loader.php"].map(k=>[k,m.files[k].sha256]));
	const facade=files.get("src/Api.php").toString();assert.ok(facade.includes("namespace LeanWorkshop;"));
	for(const method of ["read(mixed $box): int","checked(mixed $box, ?\\Amp\\Cancellation $cancellation=null): \\Amp\\Future","relay(mixed $box, mixed $first, mixed $second, ?\\Amp\\Cancellation $cancellation=null): \\Amp\\Future","open_cursor(mixed $box, ?\\Amp\\Cancellation $cancellation=null): PullStream"])
	{
		assert.ok(facade.includes("public function "+method+" {"),method);
	}
	return {archive,receipt: result.receiptSha256,tree: receipt.source.treeSha256,review: sha256(api),elaboration: sha256(ev),sites,runtime: pkg.runtimeIdentity,component: m.componentIdentity,libraries: m.libraries,hashes,fileSet: sha256(canonicalJson(m.files))};
}
