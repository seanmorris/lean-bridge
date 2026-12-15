/** @file Verify the original Composer selection, public result, four loaded libraries and clean relocation on both routes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkRecursiveComposerCaptures} from "./repaired-php-recursive-builds.mjs";
import {originalPhpRecursive} from "./repaired-php-recursive-builds.mjs";
export const recursiveComposerControlPin="46b17786cd1ab8f1a1a341b4412ce635ace7a76045d69dbe117c7494b0ddb032";
const sum=v=>sha256(canonicalJson(v)),component="lean-bridge/structured",image="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
/**
 * Verify the recursive Composer deployment and its loaded libraries.
 *
 * @param history - Previously verified build and deployment records.
 * @param r - Receipt for the repaired release.
 * @param kind - Deployment variant to verify.
 */
export function checkStockRecursiveComposer(history,r,kind)
{
	assert.equal(sum(history),"3498fb0a0a740f7ecc7927e46b9b90b3820223694c4e6326aa10cc119c6a215e");
	assert.ok(["control","repaired"].includes(kind));const repaired=kind==="repaired",product=repaired?workshopPackageProduct:corpusCandidate;
	const {records: c,installs}=r,routes=["ordinary-source","reviewed-ir"];
	assert.deepEqual([r.scope,r.kind,r.product,c.candidate,c.verifier,c.test,c.suite,c.probeHeader],
		["stock-recursive-composer",kind,product,product,repaired?"a5da8d73c585f6d66f3886fb0fc3656b11a87ef6":history.verifier,history.test,history.suite,history.probeHeader]);
	assert.equal(sum(c),r.comparison);assert.deepEqual(installs.map(v=>v.route),routes);assert.deepEqual(c.rows.map(v=>v.path),routes);
	if(!repaired)assert.deepEqual([r.hosted,r.log,r.comparison,r.originals,c.rows],[history.hosted,history.log,history.comparison,history.originals,history.rows]);
	else
	{
		assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[49065976061,150928276005,1]);checkRecursiveComposerCaptures(c.captures,c.rows);
		assert.match(r.log,/^[0-9a-f]{64}$/u);assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(Number.isSafeInteger(r.hosted.upload)&&r.hosted.upload>0&&r.hosted.bytes>0&&r.hosted.bytes<=160*2**20);
		for(const key of ["tap","report"])
		{const a=r.originals.first[key],b=r.originals.second[key];for(const s of [a,b])assert.match(s,/^[0-9a-f]{64}$/u);assert.notEqual(a,b);}
	}
	for(const [i,row] of c.rows.entries())
	{
		const old=history.rows[i],f=row.facts,trace=installs[i];
		// Compare unchanged source, contract, declarations, documented example and real native outputs across releases.
		assert.deepEqual([row.tree,row.binding,row.model,row.runtime,f.sites,f.declarations,f.libraries],[old.tree,old.binding,old.model,old.runtime,old.facts.sites,old.facts.declarations,old.facts.libraries]);
		assert.deepEqual({...f.documentation,archiveSha256: old.archive.sha256},old.facts.documentation);
		assert.deepEqual([f.checks,f.rejections,f.faults,f.tampered,f.documentation.archiveSha256],[1130,389,[65884,619],4,row.archive.sha256]);
		assert.deepEqual([trace.route,trace.image,trace.receipt,trace.archive,trace.request,trace.sources],
			[row.path,image,row.receipt,row.archive,sum({path: row.path,mixed: false}),f.sites.modes]);
		assert.equal(f.request,trace.request);assert.notEqual(trace.sources.weak,trace.sources.strict);
		const value={
			checks: 1130
			, rejections: 389
			, primitiveChecks: 0
			, shapes: ["array","list","option","result","tuple","record","variant","alias","recursive"]
			, seeds: 6
			, compiledLean: true
			, installedPackage: true
			, publicApiOnly: true
			, actualPhpBits: 64
			, nativeLibraries: f.libraries};
		const output={checks: 1130,publicResult: sum(value)},modes={strict: output,weak: output};
		assert.deepEqual(trace.calls,{composerSha256: old.facts.composer,phpSha256: old.facts.host,php: old.facts.php,direct: {[component]: "1.0.0"},resolved: {[component]: "1.0.0","brick/math": "1.0.0"},observations: {installed: modes,relocated: modes}});
	}
}
/**
 * Compare the relocated recursive PHP applications on the two releases.
 *
 * @param history - Previously verified build and deployment records.
 * @param control - Independent control run on the original release.
 * @param repaired - Repaired release and installation records.
 * @param existing - Positions already credited by other release receipts.
 */
export function stockRecursiveComposerPositions(history,control,repaired,existing)
{
	assert.equal(sum(control),recursiveComposerControlPin);
	for(const [kind,r] of [["control",control],["repaired",repaired]])checkStockRecursiveComposer(history,r,kind);
	for(const [i,row] of repaired.records.rows.entries())
	{
		const old=control.records.rows[i];assert.deepEqual([row.archive,row.receipt,row.facts.manifest],[old.archive,old.receipt,old.facts.manifest],"released PHP package differs; inspect the changed members");
	}
	const keys=[];for(const r of repaired.records.rows)
	{
		for(const p of r.facts.sites.contract.recursive)keys.push(["php-native","recursive",r.path,p].join("/"));
		for(const p of ["callback-parameter","callback-result"])keys.push(["php-native","alias",r.path,p].join("/"));
	}
	assert.equal(new Set(keys).size,12);for(const k of keys)assert.ok(!existing.has(k),"already counted: "+k);return keys;
}
/**
 * Load and verify the paired installation records for recursive Composer packages.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedRecursiveComposer(bytes,existing)
{
	const control=await bytes("php-recursive-install-control.json"),repaired=await bytes("php-recursive-installs.json");
	assert.equal(sha256(control),recursiveComposerControlPin);
	assert.equal(sha256(repaired),"7a0cd8f034dc206bae70f00a9f5a6fb5d12fe542d838c8bbcfcb055d4b7c0573");
	return stockRecursiveComposerPositions(await originalPhpRecursive(),JSON.parse(control),JSON.parse(repaired),existing);
}
