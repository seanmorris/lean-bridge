/** @file Native PHP callback cells proven by two original weak/strict Composer installations on both author routes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {phpProbeHeaderWitness} from "./candidate-php-recursive-header.mjs";
import {composerProgram,recursiveComposerSites} from "./candidate-recursive-composer.mjs";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],name="php-recursive";
/**
 * Register verified positions for recursive native PHP callbacks.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPhpRecursiveCells(exact,ledger,read)
{
	const pin=ledger.phpRecursive;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const {verifier,suite,test,probeHeader,rows}=r;
	assert.deepEqual([ledger.candidate,r.candidate,verifier,suite,r.scope,r.schemaVersion],[candidate,candidate,"4f40d1fba45d00c16bc7761a75c9ddc6918daefb","php-recursive-callables","installed-composer-recursive-and-nested-alias",1]);
	assert.equal(hash(r.inputs),"3e538f22d19daedd693bd5565fd16eb22d30943f38403c46e2d14dd349ad3afa");assert.equal(test,r.inputs["tests/"+suite+".test.mjs"]);
	assert.deepEqual(probeHeader,phpProbeHeaderWitness);assert.deepEqual(r.hosted,pin.hosted);
	assert.deepEqual(r.hosted,{run: 48245858334,job: 148104035056,attempt: 1,upload: 16257162678,bytes: 107402879,digest: "sha256:2aacd3486c2743059255ebe43d904e35b028e66c11c4eab6849ffc5e4428ed63"});
	assert.equal(r.log,pin.log);assert.equal(r.log,"f4a919c1e8ccff0728b36f8b4c5ac1dc5bab62d65e7cae1c299075b72c8992c2");
	assert.equal(hash({candidate,verifier,suite,test,probeHeader,rows}),r.comparison);assert.equal(r.comparison,pin.comparison);
	assert.equal(r.comparison,"b4832bad4d606d6e75fe13a51bb422410838bbf169ef1c9655e58ad04b31b07c");
	assert.equal(hash(r.originals),"f99aebb1e2fa994dbea391d699124bf17e5c8e8c18815615c9730cab2afaae78");
	assert.equal(hash(r.trees),"0cb161ef8f1a81554ed28e4cd3f47ca0868f598ecf910c0687bddef8f29b37fc");
	assert.deepEqual(Object.keys(r.originals),["first","second"]);for(const k of ["report","tap"])
	{
		for(const p of Object.values(r.originals))assert.match(p[k],/^[a-f0-9]{64}$/u);
		assert.notEqual(r.originals.first[k],r.originals.second[k]);
	}
	assert.deepEqual(rows.map(v=>v.path),routes);assert.notEqual(rows[0].archive.sha256,rows[1].archive.sha256);
	assert.equal(rows[0].runtime,rows[1].runtime);assert.notEqual(rows[0].tree,rows[1].tree);
	const sites=recursiveComposerSites(nativeRecursiveCallableReviewedIr(),readFileSync(new URL("../../"+composerProgram,import.meta.url),"utf8")),keys=[];
	for(const {path,tree,archive,facts: f} of rows)
	{
		assert.equal(tree,r.trees[path]);assert.deepEqual(f.sites,sites);assert.notEqual(sites.modes.strict,sites.modes.weak);
		assert.deepEqual([f.php,f.checks,f.rejections,f.faults,f.tampered],["8.3.6",1130,389,[65884,619],4]);
		assert.equal(f.documentation.archiveSha256,archive.sha256);assert.equal(f.documentation.stdout,"42\n20\n42\n");assert.equal(Object.keys(f.libraries).length,4);
		for(const [shape,positions] of [["recursive",sites.contract.recursive],["alias",["callback-parameter","callback-result"]]])for(const p of positions)keys.push(["php-native",shape,path,p].join("/"));
	}
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
