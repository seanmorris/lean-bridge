/** @file Attribute every loaded synchronous Perl iterator facade and native provider to its exact installation. */
import assert from "node:assert/strict";
import {join,relative} from "node:path";
/**
 * Require the selected interpreter, both public modules, every loaded helper and all six native/XS providers.
 *
 * @param value - Normalized actual process observations.
 * @param options - Actual installed inventory, selected command and independently probed interpreter.
 */
export function checkPerlCursorProviders(value,options)
{
	const {files,command,interpreter}=options;assert.deepEqual(value.executable,{path: command,sha256: interpreter.executableSha256});const names=Object.keys(value.modules);for(const role of ["Runtime","Dials"])assert.ok(names.includes("LeanBridge/"+role+".pm"));for(const name of names)
	{
		assert.match(name,/^LeanBridge\/(?:[A-Za-z]\w*\/)*[A-Za-z]\w*\.pm$/u);const v=value.modules[name],matches=Object.keys(files).filter(p=>p.startsWith("lib/perl5/")&&p.endsWith("/"+name));assert.deepEqual(matches,[v.path]);assert.equal(v.sha256,files[v.path].sha256);
	}const paths=Object.keys(files).filter(p=>p.endsWith(".so")).sort();assert.equal(paths.length,6,"Two XS bindings, a compiled Lean component, its resource ledger and two shared-runtime libraries");assert.deepEqual(value.native,paths.map(path=>({path,sha256: files[path].sha256})));
}
/**
 * Refuse foreign absolute providers before removing the actual physical installation prefix.
 *
 * @param observed - Raw actual in-process observations.
 * @param options - Actual prefix, complete installed inventory, command and probed interpreter.
 */
export function normalizePerlCursorProviders(observed,options)
{
	const {prefix,files,command,interpreter}=options;assert.deepEqual(Object.keys(observed).sort(),["executable","modules","native","schemaVersion"]);assert.equal(observed.schemaVersion,1);const entry=(path,sha)=>{const key=relative(prefix,path);assert.ok(key&&!key.startsWith("..")&&!key.startsWith("/"));assert.equal(path,join(prefix,key));assert.equal(files[key]?.sha256,sha,key);return {path: key,sha256: sha};},value={executable: observed.executable,modules: Object.fromEntries(Object.entries(observed.modules).map(([name,v])=>[name,entry(v.path,v.sha256)])),native: observed.native.map(v=>entry(v.path,v.sha256))};checkPerlCursorProviders(value,{files,command,interpreter});return value;
}
