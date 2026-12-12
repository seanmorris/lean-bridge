/** @file Check what the consumer requested and what stock Composer actually installed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

/**
 * Match the component ZIP from the verified handoff to the local repository,
 * the application lock, the installed metadata, and the relocated native libraries.
 *
 * @param pkg - One verified Composer package-set entry.
 * @param e - Original compiler-free Composer consumer report.
 * @param zipSum - Composer SHA-1 of the same authenticated ZIP bytes.
 */
export function nativePhpInstallGraph(pkg,e,zipSum)
{
	const name=pkg.name,version=pkg.version,[archive]=pkg.artifacts;
	assert.deepEqual([pkg.role,pkg.ecosystem,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],["component","composer","embedded",[],1]);
	assert.equal(e.archiveSha256,archive.sha256);assert.match(zipSum,/^[0-9a-f]{40}$/u);
	const {manifest,lock,installed,deployment}=e,direct={[name]: version};
	assert.deepEqual(manifest.require,direct);assert.ok(!Object.hasOwn(manifest,"scripts")&&!Object.hasOwn(manifest,"require-dev"));
	assert.deepEqual(manifest.config,{"allow-plugins": false});
	assert.equal(e.manifestSha256,sha256(canonicalJson(manifest)));
	assert.equal(manifest.repositories.length,3);assert.deepEqual(manifest.repositories[0],{"packagist.org": false});
	const selected=manifest.repositories[2],component=selected.package;
	const requirements={php: ">=8.2 <9","ext-ffi": "*","brick/math": "1.0.0"};
	assert.deepEqual([selected.type,component.name,component.version,component.require],["package",name,version,requirements]);
	assert.deepEqual([component.dist.type,component.dist.shasum],["zip",zipSum]);
	assert.match(component.dist.url,/^file:\/\/\/.+\/project\/feed\/package\.zip$/u);
	assert.deepEqual(lock["packages-dev"],[]);const resolved={[name]: version,"brick/math": "1.0.0"};
	for(const list of [lock.packages,installed.packages])
	{
		assert.equal(list.length,2);assert.deepEqual(Object.fromEntries(list.map(p=>[p.name,p.version])),resolved);
		const p=list.find(item=>item.name===name);assert.deepEqual(p.dist,component.dist);assert.deepEqual(p.require,requirements);
	}
	assert.equal(deployment["vendor/composer/installed.json"].sha256,e.installedSha256);
	assert.equal(e.packageReceipt.runtimeIdentity,pkg.runtimeIdentity);
	const nativeFiles=Object.entries(e.packageReceipt.files).filter(([path])=>/^native\/linux-x64\/lib\w+\.so$/u.test(path));
	assert.equal(nativeFiles.length,4);
	for(const [path,id] of nativeFiles)assert.deepEqual(deployment["vendor/"+name+"/"+path],id);
	const [runtime]=nativeFiles.filter(([path])=>path==="native/linux-x64/libleanshared.so");
	assert.ok(runtime,"Missing embedded Lean runtime");assert.match(runtime[1].sha256,/^[a-f0-9]{64}$/u);
	return {direct,resolved,archive: archive.sha256,dist: zipSum,runtime: runtime[1].sha256};
}
