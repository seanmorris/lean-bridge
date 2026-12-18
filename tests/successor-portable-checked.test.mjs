/** @file Distinguish an application requesting a component from a direct archive, path override or forced transitive dependency. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkedCargoResolution} from "../scripts/lib/successor-portable-checked-cargo.mjs";
import {checkNamedPortableTrace} from "../scripts/lib/successor-portable-checked-resolution.mjs";
import {portableCheckedClient} from "../scripts/lib/candidate-portable-checked.mjs";
import {comparePortableInstalls} from "../scripts/lib/successor-portable-checked-replay.mjs";

const name="callback-checked-records",suite="callback-checked-record",registry="registry+https://github.com/rust-lang/crates.io-index";
const hash="c".repeat(64),dependencyHash="481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8",wheel="callback_checked_records-1.0.0-py3-none-manylinux_2_38_x86_64.whl";
const pkg={name,version: "1.0.0",artifacts: [{path: "archives/"+wheel,sha256: hash}]};
test("pip may request only the component; it selects the typing wheel transitively on 3.11 and not on 3.12",()=>{
	const p=portableCheckedClient(suite,"python"),component={name,version: "1.0.0",file: wheel,requested: true,sha256: hash};
	const extra={name: "typing-extensions",version: "4.16.0",file: "typing_extensions-4.16.0-py3-none-any.whl",sha256: dependencyHash,requested: false};
	const requires=['typing_extensions (<5,>=4.6); python_version < "3.12"'];
	for(const version of ["3.11.18","3.12.16"])
	{
		const older=version==="3.11.18",trace={
			archive: hash
			, inner: hash
			, interpreter: hash
			, source: hash
			, bounds: hash
			, version
			, requires
			, resolvedOffline: true
			, observations: [false,true].map(relocated=>({relocated,outputs: [p.success+":"+p.checks+"\n",p.boundary]}))
			, resolution: {requested: [name+"==1.0.0"],pip: "26.1",selected: [component,...older?[extra]:[]]}
			, dependency: older?{name: "typing_extensions",version: extra.version,sha256: extra.sha256,archive: extra.file,bytes: 200}:null};
		const check=t=>checkNamedPortableTrace({suite,profile: "python",trace: t,pkg,client: hash,bounds: hash,version,requires});
		check(trace);
		const local=structuredClone(trace);local.interpreter="b".repeat(64);local.resolution.pip="25.1";
		check(local);comparePortableInstalls("python",trace,local);
		const different=structuredClone(local);different.inner="e".repeat(64);
		assert.throws(()=>comparePortableInstalls("python",trace,different));
		for(const mutate of [
			t=>{t.resolution.requested=[wheel];}
			, t=>{t.resolution.selected[0].sha256="a".repeat(64);}
			, t=>{t.observations[1].outputs[1]="not run";}
			, t=>{if(older)t.resolution.selected[1].requested=true;else t.resolution.selected.push(extra);}
		]){const bad=structuredClone(trace);mutate(bad);assert.throws(()=>check(bad));}
	}
});
test("different Rust binaries are allowed; the lock, project, registry, and relocated observations must agree",()=>{
	const result={lock: hash,manifest: hash,inner: hash,sourceRemoved: true,resolution: {source: registry},observations: [{relocated: false},{relocated: true}],executables: {consumer: hash,bounds: dependencyHash}};
	const local={...result,executables: {consumer: "a".repeat(64),bounds: "b".repeat(64)}};comparePortableInstalls("rust",result,local);
	for(const patch of [{manifest: dependencyHash},{lock: dependencyHash},{inner: dependencyHash},{observations: result.observations.slice(0,1)},{sourceRemoved: false},{executables: {consumer: hash,bounds: hash}}])
		assert.throws(()=>comparePortableInstalls("rust",result,{...local,...patch}));
});
test("Cargo verifies registry selection and every locked checksum, not merely a working path dependency",()=>{
	const version="1.0.0",req={name,req: "=1.0.0",source: registry},packages=[{id: "app",name: "checked-consumer",source: null,dependencies: [req]}
		, {id: "comp",name,source: registry,version}
		, {id: "sha",name: "sha2",source: registry,version: "0.10.9"}];
	const graph={packages,resolve: {root: "app",nodes: [{id: "app",deps: [{pkg: "comp"}]}]}};
	const vendor={packages: [{directory: "sha2-0.10.9",checksum: dependencyHash}]};
	const lock=[["checked-consumer",version,null],[name,version,hash],["sha2","0.10.9",dependencyHash]].map(([n,v,sum])=>'[[package]]\nname = "'+n+'"\nversion = "'+v+'"\n'+(sum?'source = "'+registry+'"\nchecksum = "'+sum+'"\n':"")).join("\n");
	const check=g=>checkedCargoResolution(g,lock,pkg,vendor);assert.deepEqual(check(graph).requested,[name+"=1.0.0"]);
	for(const change of [
		g=>{g.packages[0].dependencies[0].path="/some/component";}
		, g=>{g.packages[0].dependencies[0].req="*";}
		, g=>{g.packages[1].source=null;}
		, g=>{g.resolve.nodes[0].deps=[{pkg: "sha"}];}
	]){const bad=structuredClone(graph);change(bad);assert.throws(()=>check(bad));}
	assert.throws(()=>checkedCargoResolution(graph,lock.replace(hash,"a".repeat(64)),pkg,vendor));
});
