/** @file Qualify only the four recursive and two nested-alias positions on each installed NuGet route. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {dotnetRecursiveSites,nugetRecursiveRoutes} from "./candidate-dotnet-recursive.mjs";
import {recursiveNugetInputDigest,recursiveNugetOrigin,recursiveNugetNegativeSources} from "./candidate-dotnet-recursive-replay.mjs";
import {aliasPositions} from "./candidate-nested-alias.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const name="nuget-recursive",roots=["ff53a12761e645ce6c76f7a2e06a19ad73e2c5cd9f6fdc3a672614ddd15c960d","535d4b77f3cb3e68bba3c83f6f9f2c403623fc691074a48f860dcdfcf9a2feab"];
const get=p=>readFileSync(new URL("../../"+p,import.meta.url)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Register verified positions for NuGet recursive values and nested aliases.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addNugetRecursiveCells(exact,ledger,read)
{
	const pin=ledger.nugetRecursive;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw),o=recursiveNugetOrigin;assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.run,r.job,r.attempt,r.schemaVersion,r.scope,r.inputs],[corpusCandidate,corpusCandidate,o.verifier,o.run,o.job,1,1,"installed-nuget-recursive-and-nested-alias",recursiveNugetInputDigest]);
	assert.equal(r.log,pin.log);hex(r.log);hex(r.tools.dotnet);assert.equal(r.tools.sdk,"8.0.424");assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	assert.deepEqual(r.routes.map(b=>b.route),nugetRecursiveRoutes);assert.deepEqual(Object.keys(pin.uploads).sort(),nugetRecursiveRoutes);
	const [a,b]=r.routes;for(const k of ["tree","upload","digest","comparison"])assert.notEqual(a[k],b[k]);
	for(const k of ["archive","model","receipt","binding","assembly"])assert.notEqual(a.facts[k],b.facts[k]);
	assert.equal(a.package.runtime,b.package.runtime);assert.equal(a.package.component,b.package.component);
	const sites=dotnetRecursiveSites(nativeRecursiveCallableReviewedIr(),get);
	const negative=recursiveNugetNegativeSources(get("tests/helpers/dotnet-recursive-callable-types.mjs").toString()).map(({name,codes,sourceSha256: source})=>({name,codes,source}));
	const keys=[];
	for(const [i,row] of r.routes.entries())
	{
		const {route,digest,bytes,upload,comparison,trials,tree,package: p,facts: f}=row;
		assert.deepEqual({upload,bytes,digest,comparison,trials},pin.uploads[route]);
		assert.ok(Number.isSafeInteger(upload)&&upload>0&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=128*2**20);
		assert.match(digest,/^sha256:[a-f0-9]{64}$/u);assert.equal(trials.length,2);assert.notEqual(...trials);
		assert.equal(tree,roots[i]);assert.equal(f.tree,tree);assert.deepEqual(f.sites,sites);assert.deepEqual(f.negative,negative);
		assert.equal(f.archive,p.archive);assert.equal(f.inner,p.manifest);assert.deepEqual(p.api,{"lib/net8.0/LeanBridge.Structured.dll": f.assembly});
		const lib=Object.entries(f.libraries).filter(([k])=>/^runtimes\/linux-x64\/native\/libcomponent_[0-9a-f]+\.so$/u.test(k));
		assert.equal(lib.length,1);assert.equal(lib[0][1],p.component);assert.equal(Object.keys(f.libraries).length,4);
		assert.deepEqual(f.original,{checks: 15,mode: "public"});assert.deepEqual(f.recursive,{checks: 8808,layout: 170,nesting: 64});
		assert.deepEqual(f.lifetimes,{checks: 19,capacity: 4096,identities: 0,finalized: true});
		for(const h of [...trials,comparison,f.archive,f.assembly,f.inner,f.receipt,f.binding,f.model,p.runtime,p.component,p.fileSet,...Object.values(f.libraries),...Object.values(f.doc)])hex(h);
		for(const [shape,positions] of [["recursive",sites.contract.recursive],["alias",aliasPositions]])for(const pos of positions)keys.push(["dotnet",shape,route,pos].join("/"));
	}
	assert.equal(keys.length,12);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
