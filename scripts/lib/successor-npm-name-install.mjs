/** @file Install one exact component by name with only its declared runtime, from a closed release feed. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {parseNpmPackageCoordinate,verifyComponentPackageReceipt} from "../../src/release/component-package-receipt.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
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
	const receipt=JSON.parse(await readFile(receiptPath));
	const entries=[receipt.package,receipt.runtime].map(item=>({...parseNpmPackageCoordinate(item.package),archive: item.archive,sha256: item.sha256}));
	return installPair(app,dir,pkg,entries,react);
}
/**
 * Resolve an authenticated npm-only package set by its component name, not its two tarball paths.
 *
 * @param app - Empty application directory.
 * @param dir - Unmodified publisher handoff.
 * @param pkg - Expected public application dependency.
 * @param [react] - Locked framework packages for an application that actually uses React.
 */
export async function installSuccessorNpmSetByName(app,dir,pkg,react)
{
	return installPair(app,dir,pkg,await setEntries(dir,pkg),react);
}

/**
 * Install two independently authored public components in one application; npm must supply their single shared runtime.
 *
 * @param app - Empty downstream project.
 * @param dir - Primary component package set.
 * @param pkg - Primary public name.
 * @param peerDir - Independent peer package set.
 * @param peerName - Peer's public name.
 * @param react - Optional locked browser framework.
 */
export async function installSuccessorNpmPeersByName(app,dir,pkg,peerDir,peerName,react)
{
	assert.notEqual(pkg,peerName);
	const entries=await setEntries(dir,pkg),[peer,rt]=await setEntries(peerDir,peerName);
	assert.deepEqual(rt,entries[1],"Peer does not share the primary runtime archive");
	return installPair(app,dir,pkg,entries,react,{dir: peerDir,entry: peer});
}

/**
 * Read the two authenticated entries of an npm-only component release.
 *
 * @param dir - Verified package handoff.
 * @param pkg - Public component name.
 */
async function setEntries(dir,pkg)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.deepEqual([receipt.packages.length,receipt.profiles.length,result.archives],[2,1,2]);
	const [component,runtime]=["component","runtime"].map(role=>{
		const matches=receipt.packages.filter(p=>p.role===role);assert.equal(matches.length,1);return matches[0];
	});
	const expectedRuntime="@lean-bridge/runtime";
	assert.deepEqual([component.name,runtime.name,component.runtimeDelivery,runtime.runtimeDelivery],[pkg,expectedRuntime,"dependency","provided"]);
	assert.deepEqual(component.requires,[{ecosystem: "npm",name: expectedRuntime,version: runtime.version}]);assert.deepEqual(runtime.requires,[]);
	return [component,runtime].map(p=>{
		assert.deepEqual([p.ecosystem,p.target,p.profile,p.runtimeIdentity,p.artifacts.length],["npm","npm",receipt.profiles[0].id,receipt.profiles[0].runtimeIdentity,1]);
		return {name: p.name,version: p.version,archive: p.artifacts[0].path,sha256: p.artifacts[0].sha256};
	});
}

/**
 * Load only the validated, named artifacts; installer checks installed files against these archives.
 *
 * @param app - Empty downstream project.
 * @param dir - Directory containing the verified receipt.
 * @param pkg - Direct component name.
 * @param entries - Ordered component/runtime descriptors from the verified receipt.
 * @param react - Optional locked framework feed.
 * @param peer - Second independently requested component, only when the application uses both.
 */
async function installPair(app,dir,pkg,entries,react,peer=null)
{
	const packages=[];
	for(const [root,item] of [...entries.map(e=>[dir,e]),...peer?[[peer.dir,peer.entry]]:[]])
	{
		const {name,version}=item,bytes=await readFile(join(root,item.archive));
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
	if(peer)
	{
		const other=packages[2];assert.deepEqual([other.name,other.version,other.manifest.dependencies],[peer.entry.name,"1.0.0",{[runtime.name]: runtime.version}]);
		direct[other.name]=other.version;
	}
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
