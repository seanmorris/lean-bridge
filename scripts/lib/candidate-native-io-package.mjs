/** @file Inspect the shipped native IO interfaces, not just the publisher's adjacent JSON files. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readClosedPackageZip } from "../../tests/helpers/closed-package-zip.mjs";
import { readOwnedPerlCallbackVariantTar as untar } from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { checkHostErrorInterface } from "../../tests/helpers/check-host-error-interface.mjs";

const inventory=(files,m,path)=>{
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),path].sort());
	for(const [p,f] of Object.entries(m.files))
	{const bytes=files.get(p);assert.deepEqual([bytes.length,sha256(bytes)],[f.bytes,f.sha256],p);}
};
/**
 * Require the exported identity call to preserve an explicitly leased, host-owned Box.
 *
 * @param api - Interface recovered from inside the original component.
 * @param target - Downstream language.
 */
export function workshopObject(api,target)
{
	checkHostErrorInterface(api);const box="host:meter.Box",type={kind: "named",id: box};
	const t=api.types.filter(v=>v.id===box);assert.equal(t.length,1);
	assert.deepEqual([t[0].kind,t[0].host.dynamic,t[0].host.identity,t[0].host.targets],["resource",false,"weak-canonical",[target]]);
	const d=api.declarations.filter(v=>v.id==="lean:Workshop.identity");assert.equal(d.length,1);
	assert.equal(d[0].parameters.length,1);for(const s of [...d[0].parameters,d[0].result])
		assert.deepEqual([s.type,s.ownership,s.lifetime],[type,"lease",{anchor: null,scope: "explicit"}]);
}

/**
 * Check package manifests, actual entry points and compiled byte identities.
 * The separate shared runtime archive is covered by the verified package-set receipt.
 *
 * @param dir - One authenticated first-pass handoff.
 * @param suite - Hosted selection.
 * @param target - Ecosystem.
 * @param row - First and second builds' mutually verified route facts.
 * @param floor - Expected package floor (historical controls use a different builder).
 */
export async function inspectNativeIoPackage(dir,suite,target,row,floor="2.38")
{
	const receipt=JSON.parse(await readFile(join(dir,"package-set-receipt.json")));
	const pkg=receipt.packages.find(p=>p.role==="component"),[a]=pkg.artifacts;assert.equal(pkg.artifacts.length,1);
	const bytes=await readFile(join(dir,a.path));assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
	const python=target==="pypi",rust=target==="cargo",native=!python && !rust,base=pkg.name+"-"+pkg.version;
	if(!python) assert.equal(a.path,"archives/"+base+(rust ? ".crate" : "-"+target+".tar.gz"));
	const files=python ? readClosedPackageZip(bytes) : untar(bytes,base+(rust ? "" : "-"+target));
	const prefix=python ? "lean_journal/" : rust ? "lean-bridge/" : "share/lean-bridge/";
	const model=files.get(prefix+"binding-ir.json"),evidence=files.get(prefix+"elaboration.json");
	assert.deepEqual(model,await readFile(join(dir,"binding-ir.json")));assert.deepEqual(evidence,await readFile(join(dir,"host-export-evidence.json")));
	const path=python ? prefix+"host-component.json" : rust ? prefix+"package-receipt.json" : "lean-bridge-package.json";
	const manifest=files.get(path),m=JSON.parse(manifest);assert.equal(manifest.toString(),canonicalJson(m));
	assert.deepEqual([m.bindingIrSha256,m.runtimeIdentity],[row.binding,row.runtime]);assert.match(m.componentIdentity,/^[0-9a-f]{64}$/u);
	if(native || rust)
	{
		inventory(files,m,path);assert.deepEqual([m.profile,m.name,m.version,m.glibcMinimumVersion],[row.profile,pkg.name,pkg.version,floor]);
		if(native)
		{
			assert.deepEqual([m.kind,m.ecosystem,sha256(files.get(prefix+"runtime.json"))],["lean-bridge-native-c-package",target,row.runtime]);
			if(suite.startsWith("workshop-")) workshopObject(JSON.parse(model),target);
		}
		else
		{
			assert.deepEqual([m.role,m.schemaVersion],["component",1]);
			const [runtime]=receipt.packages.filter(p=>p.role==="runtime");assert.match(m.supportId,/^[0-9a-f]{64}$/u);
			assert.equal(runtime.version,"1.0.0-r"+m.supportId);assert.deepEqual(pkg.requires,[{ecosystem: "cargo",name: runtime.name,version: runtime.version}]);
			const lock=files.get("Cargo.lock").toString();assert.ok(lock.includes('name = "'+runtime.name+'"\nversion = "'+runtime.version+'"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "'+runtime.artifacts[0].sha256+'"'));
		}
	}
	else
	{
		const abi=suite.slice(-3);assert.equal(m.tag,"cp"+abi+"-cp"+abi+"-linux_x86_64");
		assert.equal(m.binary,"_native.cpython-"+abi+"-x86_64-linux-gnu.so");assert.equal(sha256(files.get(prefix+m.binary)),m.binarySha256);
		const [runtime]=receipt.packages.filter(p=>p.role==="runtime");assert.equal(m.runtimePackageVersion,runtime.version);
		assert.ok(files.get("lean_journal-1.0.0.dist-info/METADATA").toString().split("\n").includes("Requires-Dist: "+runtime.name+" (=="+runtime.version+")"));
	}
	return {route: row.route,archive: a.sha256,manifest: sha256(manifest),model: sha256(model),elaboration: sha256(evidence),component: m.componentIdentity};
}
