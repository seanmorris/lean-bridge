/** @file Install one exact component by name with only its declared runtime, from a closed release feed. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {parseNpmPackageCoordinate,verifyComponentPackageReceipt} from "../../src/release/component-package-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";

/**
 * Seed an isolated cache using registry resolution, then stop the registry and install offline.
 *
 * @param app - Empty downstream directory.
 * @param dir - Authenticated component/runtime handoff.
 * @param pkg - Expected public package name.
 * @param [react] - Optional separate feed directory and locally locked framework archives.
 */
export async function installSuccessorNpmByName(app,dir,pkg,react)
{
	const receiptPath=join(dir,"component-package-receipt.json");
	await verifyComponentPackageReceipt({receiptPath});
	const receipt=JSON.parse(await readFile(receiptPath)),packages=[];
	for(const item of [receipt.package,receipt.runtime])
	{
		const {name,version}=parseNpmPackageCoordinate(item.package),bytes=await readFile(join(dir,item.archive));
		assert.equal(sha256(bytes),item.sha256);
		const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const manifest=JSON.parse(files.get("package.json"));assert.deepEqual([manifest.name,manifest.version],[name,version]);
		for(const k of ["scripts","bin","optionalDependencies","peerDependencies","bundledDependencies","bundleDependencies","overrides","workspaces"])
			assert.equal(manifest[k],undefined,k);
		const integrity="sha512-"+createHash("sha512").update(bytes).digest("base64");
		packages.push({name,version,bytes,manifest,files,sha256: item.sha256,integrity});
	}
	const [component,runtime]=packages;assert.deepEqual([component.name,component.version,runtime.name],[pkg,"1.0.0","@lean-bridge/runtime"]);
	assert.deepEqual(component.manifest.dependencies,{[runtime.name]: runtime.version});assert.deepEqual(runtime.manifest.dependencies??{},{});
	const direct={[pkg]: component.version};
	if(react)
	{
		assert.deepEqual(react.framework.map(p=>p.name),["react","react-dom","scheduler"]);
		for(const f of react.framework)
		{
			const pin=react.lock.packages["node_modules/"+f.name];
			assert.equal(f.version,pin.version);assert.equal(f.archive,"framework/"+f.name+"-"+pin.version+".tgz");
			const bytes=await readFile(join(react.base,f.archive));assert.equal(sha256(bytes),f.sha256);
			const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20}),manifest=JSON.parse(files.get("package.json"));
			assert.deepEqual([manifest.name,manifest.version,manifest.dependencies??{},manifest.peerDependencies??{}],[f.name,pin.version,pin.dependencies??{},pin.peerDependencies??{}]);
			for(const k of ["scripts","bin","optionalDependencies","bundledDependencies","bundleDependencies","overrides","workspaces"])assert.equal(manifest[k],undefined,k);
			packages.push({name: f.name,version: f.version,bytes,manifest,files,sha256: f.sha256,integrity: "sha512-"+createHash("sha512").update(bytes).digest("base64")});
			if(f.name!=="scheduler")direct[f.name]=f.version;
		}
	}
	return installVerifiedNpmByName(app,packages,direct);
}
