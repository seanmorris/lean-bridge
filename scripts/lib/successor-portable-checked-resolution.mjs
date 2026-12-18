/** @file Match each installer selection to the authenticated original package before interpreting its callback results. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {portableChecked,checkPortableCheckedObservations} from "./candidate-portable-checked.mjs";

/**
 * Validate the selected distribution, transitive dependency set, source and both deployments.
 * The Python marker is evaluated separately on the two supported interpreter floors.
 *
 * @param options - Host, fixed suite, original receipt entry, vendor record and observed run.
 */
export function checkNamedPortableTrace(options)
{
	const {suite,profile,trace}=options;
	checkPortableCheckedObservations(suite,profile,trace);
	checkPortableResolver(portableChecked[suite].name,options);
}
/**
 * Validate the stock resolver independently of the particular mathematical value under test.
 *
 * @param name - Public name fixed by the release contract.
 * @param options - Selected component, archived dependency feed, compiler-free install and original caller hashes.
 */
export function checkPortableResolver(name,options)
{
	const {profile,trace,pkg,client,bounds,vendor,version,requires}=options;
	const [f]=pkg.artifacts,{resolution: r}=trace,filename=basename(f.path);assert.equal(pkg.artifacts.length,1);
	assert.deepEqual([pkg.name,pkg.version,trace.archive,trace.source,trace.bounds],[name,"1.0.0",f.sha256,client,bounds]);
	if(profile==="python")
	{
		assert.ok(["3.11.18","3.12.16"].includes(version));assert.deepEqual([trace.version,trace.resolvedOffline,trace.requires],[version,true,requires]);
		assert.match(trace.interpreter,/^[a-f0-9]{64}$/u);assert.match(trace.inner,/^[a-f0-9]{64}$/u);
		const transitive=version==="3.11.18"&&requires.length!==0;
		if(requires.length)assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);
		const d={name: "typing-extensions",version: "4.16.0",file: "typing_extensions-4.16.0-py3-none-any.whl",sha256: "481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8",requested: false};
		assert.deepEqual(r.requested,[name+"==1.0.0"]);assert.match(r.pip,/^\d+\.\d+(?:\.\d+)*$/u);
		assert.deepEqual(r.selected,[{name,version: "1.0.0",file: filename,sha256: f.sha256,requested: true},...transitive?[d]:[]]);
		if(transitive)
		{
			const dep=trace.dependency;assert.ok(Number.isSafeInteger(dep.bytes)&&dep.bytes>0);
			assert.deepEqual([dep.name,dep.version,dep.archive,dep.sha256],["typing_extensions",d.version,d.file,d.sha256]);
		}
		else assert.equal(trace.dependency,null);
	}
	else if(profile==="ruby")
	{
		const full=name+"-1.0.0-x86_64-linux";assert.equal(filename,full+".gem");assert.match(trace.interpreter,/^[a-f0-9]{64}$/u);
		assert.match(r.toolVersion,/^\d+(?:\.\d+)+$/u);assert.deepEqual(r,{requested: [name+"=1.0.0"],selected: name,version: "1.0.0",file: filename,archive: f.sha256,manager: "gem",toolVersion: r.toolVersion,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]});
	}
	else
	{
		assert.equal(profile,"rust");assert.equal(trace.sourceRemoved,true);assert.equal(trace.registry,vendor.sha256);
		for(const v of [trace.inner,trace.lock,trace.manifest,trace.executables.consumer,trace.executables.bounds])assert.match(v,/^[a-f0-9]{64}$/u);
		assert.notEqual(trace.executables.consumer,trace.executables.bounds);
		const selected=Object.fromEntries(vendor.packages.map(p=>[p.directory,p.checksum]));selected[name+"-1.0.0"]=f.sha256;
		assert.deepEqual(r,{requested: [name+"=1.0.0"],source: "registry+https://github.com/rust-lang/crates.io-index",selected});
	}
}
