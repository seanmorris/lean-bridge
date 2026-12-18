/** @file Public checked callbacks, real loaded-provider identities and relocation on one selected Perl ABI. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {basename,join,relative} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofModes,runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stockPerlCheckedSpecs={
	fin: {module: "LeanBridge::ReviewedCallbacks",original: {calls: 5,checks: 31,rejected: 5,schemaVersion: 1},boundary: {calls: 5,checks: 33,rejected: 9,schemaVersion: 1}}
	, subtype: {module: "LeanBridge::CallbackSubtypes",original: {calls: 5,checks: 34,rejected: 6,schemaVersion: 1},boundary: {calls: 2,checks: 25,nestedCalls: 2,rejected: 10,schemaVersion: 1}}
};
export const stockPerlCheckedCallers={fin: "0deb34cd509279b004d02a1b5e08b41e854191038b85b729020c65b25ed0f53b",subtype: "8908bd4767444d1b715547dab8afa4d890897dfb1b1c4a834a2feada8a0fce06",observer: "4846362ad75342733615d3eab3fdddfd47240f1a21f3a5145190c7319c2f688c"};
export const stockPerlCheckedInterpreters=["c42996ff51604c680e750f3f445765436a04292575f8b15095930af02faba4c8","5526d24ded88c1c02c6166a45fe34b064c2f9f6d3e3cfae82525049572d77a3d","03f8e3368d9f5ee75c77b2c139a99b09a2326967e448639c1584f5fc725e04fc","4379d8d286f8795c9033af2d66d333571fe234d45889cd6778a57aec9344130c"];
/**
 * Recheck the complete retained relative provider identities against the actual installed inventory.
 *
 * @param value - Retained in-process observation, with paths normalized relative to its moved prefix.
 * @param options - Installed files, pinned executable identity and selected component namespace.
 */
export function checkStockPerlCheckedLoaded(value,options)
{
	const {files,command,interpreter,module}=options;assert.deepEqual(value.executable,{path: command,sha256: interpreter.executableSha256});const names=["LeanBridge/Runtime.pm",module.replaceAll("::","/")+".pm"].sort();assert.deepEqual(Object.keys(value.modules).sort(),names);for(const name of names)
	{
		const v=value.modules[name],matches=Object.keys(files).filter(p=>p.startsWith("lib/perl5/")&&p.endsWith("/"+name));assert.deepEqual(matches,[v.path]);assert.equal(v.sha256,files[v.path].sha256);
	}const paths=Object.keys(files).filter(p=>p.endsWith(".so")).sort();assert.equal(paths.length,5);assert.deepEqual(value.native,paths.map(path=>({path,sha256: files[path].sha256})));assert.equal(new Set(paths.map(p=>basename(p))).size,5);
}
/**
 * Reject a correct-looking result from a different Perl, facade, shared runtime or compiled Lean provider.
 *
 * @param observed - Actual in-process library and executable observations.
 * @param options - Exact installed prefix, full inventory, executable, interpreter and module.
 */
export function checkStockPerlCheckedObservation(observed,options)
{
	const {prefix,files,command,interpreter,module}=options;
	assert.deepEqual(Object.keys(observed).sort(),["executable","modules","native","schemaVersion"]);assert.equal(observed.schemaVersion,1);assert.deepEqual(observed.executable,{path: command,sha256: interpreter.executableSha256});
	const names=["LeanBridge/Runtime.pm",module.replaceAll("::","/")+".pm"].sort();assert.deepEqual(Object.keys(observed.modules).sort(),names);
	const entry=(path,sha)=>{const key=relative(prefix,path);assert.ok(key&&!key.startsWith("..")&&!key.startsWith("/"));assert.equal(path,join(prefix,key));assert.equal(files[key]?.sha256,sha,key);return {path: key,sha256: sha};};
	const modules=Object.fromEntries(names.map(name=>{const value=observed.modules[name],v=entry(value.path,value.sha256),matches=Object.keys(files).filter(p=>p.startsWith("lib/perl5/")&&p.endsWith("/"+name));assert.deepEqual(matches,[v.path]);return [name,v];}));
	const expected=Object.keys(files).filter(p=>p.endsWith(".so")).sort();assert.equal(expected.length,5,"Two XS bindings and three native Lean providers");assert.deepEqual(observed.native.map(p=>relative(prefix,p.path)),expected);const native=observed.native.map(p=>entry(p.path,p.sha256));
	const result={executable: observed.executable,modules,native};checkStockPerlCheckedLoaded(result,options);return result;
}
/**
 * One ABI, both exact prepared/XS-only delivery modes, unchanged original caller plus extra boundary caller.
 *
 * @param options - Immutable installer, exact handoff, selected Perl, component-only resolver and callers.
 */
export async function runStockPerlChecked(options)
{
	const {kind,configuration,command,records,load,packages,handoff,source,bounds,observer,resolveComponent}=options;
	const spec=stockPerlCheckedSpecs[kind];assert.ok(spec);const client={component: packages.find(p=>p.role==="component").artifacts[0].sha256,runtime: packages.find(p=>p.role==="runtime").artifacts[0].sha256,installs: []};
	for(const mode of perlProofModes)
	{
		const dir=join(records,configuration,mode),row=await runVerifiedPerlInstall({load,command,configuration,mode,handoff,packages,caller: source,resolveComponent,output: dir,archiveReplay: true},spec.module,async({root,env,runCopied,interpreter})=>{
			await writeFile(join(root,"boundary.pl"),bounds,{flag: "wx"});await writeFile(join(root,"observe.pl"),observer,{flag: "wx"});const files=JSON.parse(await readFile(join(dir,"installed-files.json")));
			const run=async cwd=>{
				const values=[];assert.deepEqual(await readFile(join(cwd,"observe.pl")),observer);for(const [name,pinned,expected] of [["consumer.pl",source,spec.original],["boundary.pl",bounds,spec.boundary]])
				{
					assert.deepEqual(await readFile(join(cwd,name)),pinned);const prefix=join(cwd,"installed"),output=name+".loaded.json",r=await runCopied(command,["observe.pl",name,spec.module,prefix,output],cwd,{...env,PERL5LIB: join(prefix,"lib/perl5")});assert.equal(r.stderr,"");assert.deepEqual(JSON.parse(r.stdout),expected);assert.equal(r.stdout,JSON.stringify(expected)+"\n");const observed=JSON.parse(await readFile(join(cwd,output)));values.push({outcome: JSON.parse(r.stdout),loaded: checkStockPerlCheckedObservation(observed,{prefix,files,command,interpreter,module: spec.module})});
				}return values;
			};
			const cold=await run(root),moved=root+"-relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});const relocated=await run(moved);await assert.rejects(lstat(root),{code: "ENOENT"});assert.deepEqual(cold,relocated);return {prefix: join(moved,"installed"),observation: {cold,relocated,probe: sha256(bounds),observer: sha256(observer),providers: hash(cold.map(v=>v.loaded))}};
		});client.installs.push(row);
	}return client;
}
