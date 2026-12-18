/** @file Attribute all actual Perl host-field providers to the exact installed package namespace and selected interpreter. */
import assert from "node:assert/strict";
import {join,relative} from "node:path";
/**
 * Requalify normalized actual process observations; every LeanBridge helper must come from these packages.
 *
 * @param value - Actual executable, loaded Perl modules and seven native/XS providers.
 * @param options - Exact installed file inventory, selected command and probed interpreter.
 */
export function checkPerlPairProviders(value,options)
{
	const {files,command,interpreter}=options;assert.deepEqual(value.executable,{path: command,sha256: interpreter.executableSha256});const names=Object.keys(value.modules);for(const role of ["Runtime","Gauge","Inspector"])assert.ok(names.includes("LeanBridge/"+role+".pm"));for(const name of names)
	{
		assert.match(name,/^LeanBridge\/(?:[A-Za-z]\w*\/)*[A-Za-z]\w*\.pm$/u);const v=value.modules[name],matches=Object.keys(files).filter(p=>p.startsWith("lib/perl5/")&&p.endsWith("/"+name));assert.deepEqual(matches,[v.path]);assert.equal(v.sha256,files[v.path].sha256);
	}const paths=Object.keys(files).filter(p=>p.endsWith(".so")).sort();assert.equal(paths.length,7,"Three XS bindings, two compiled Lean components and two shared-runtime libraries");assert.deepEqual(value.native,paths.map(path=>({path,sha256: files[path].sha256})));
}
/**
 * Reject foreign provider paths before normalizing away the physical installation prefix.
 *
 * @param observed - Raw actual in-process observations.
 * @param options - Actual prefix, complete installed inventory, interpreter executable and identity.
 */
export function normalizePerlPairProviders(observed,options)
{
	const {prefix,files,command,interpreter}=options;assert.deepEqual(Object.keys(observed).sort(),["executable","modules","native","schemaVersion"]);assert.equal(observed.schemaVersion,1);assert.deepEqual(observed.executable,{path: command,sha256: interpreter.executableSha256});const entry=(path,sha)=>{const key=relative(prefix,path);assert.ok(key&&!key.startsWith("..")&&!key.startsWith("/"));assert.equal(path,join(prefix,key));assert.equal(files[key]?.sha256,sha,key);return {path: key,sha256: sha};},modules=Object.fromEntries(Object.entries(observed.modules).map(([name,v])=>[name,entry(v.path,v.sha256)])),native=observed.native.map(v=>entry(v.path,v.sha256)),value={executable: observed.executable,modules,native};checkPerlPairProviders(value,{files,command,interpreter});return value;
}
