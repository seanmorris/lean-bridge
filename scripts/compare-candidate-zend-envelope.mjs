/** @file Compare the original archives from two independently located recursive PHP-Wasm builds. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {envelopePins,envelopeSite} from "./lib/candidate-recursive-envelope.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";

const [one,two,...extra]=process.argv.slice(2);
assert.ok(one && two && !extra.length);
const first=await realpath(one),second=await realpath(two);
assert.notEqual(first,second,"need independently located builds");

/**
 * Open the envelope handoff for one of the two PHP-Wasm builds.
 *
 * @param root - Root directory for this isolated replay.
 */
async function load(root)
{
	const fact=JSON.parse(await readFile(join(root,"build.json")));
	assert.equal(fact.candidate,corpusCandidate);
	assert.ok(["ordinary-source","reviewed-ir"].includes(fact.route));
	assert.equal(fact.review,fact.route==="reviewed-ir"?envelopePins.review:null);
	assert.deepEqual(fact.sites,envelopeSite);
	const release=join(root,"release"),archives={};
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
	assert.deepEqual([result.receiptSha256,receipt.source.treeSha256],[fact.receipt,fact.tree]);
	for(const pkg of receipt.packages)
	{
		const [a]=pkg.artifacts,b=await readFile(join(release,a.path));
		assert.equal(pkg.artifacts.length,1);assert.equal(sha256(b),a.sha256);
		assert.equal(fact.archives[pkg.role],a.sha256);archives[pkg.role]=b;
	}
	assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
	return {fact,archives};
}
const a=await load(first),b=await load(second);
for(const k of ["candidate","route","source","tree","review","sites"])assert.deepEqual(a.fact[k],b.fact[k],k);
const differences=[];
for(const k of ["api","component","runtime"])
{
	if(a.archives[k].equals(b.archives[k]))continue;
	const unpack=k==="api"?readClosedPackageZip:bytes=>readClosedPackageTarGz(bytes,{root: "package"});
	const x=unpack(a.archives[k]),y=unpack(b.archives[k]);
	const members=[...new Set([...x.keys(),...y.keys()])].sort().filter(n=>!x.has(n)||!y.has(n)||!x.get(n).equals(y.get(n)));
	differences.push({role: k,first: a.fact.archives[k],second: b.fact.archives[k],members});
}
console.log(JSON.stringify({route: a.fact.route,tree: a.fact.tree,archives: a.fact.archives,differences},null,2));
assert.deepEqual(differences,[],"Relocation changed the original package bytes");
assert.equal(a.fact.receipt,b.fact.receipt,"Relocation changed the original receipt");
