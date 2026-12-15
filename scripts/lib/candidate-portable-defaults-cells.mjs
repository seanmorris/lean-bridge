/** @file Validate both host-language defaults and independent wrong-type rejections before admitting signatures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portablePackageKeys} from "./candidate-portable-dependent-cells.mjs";
import {portableDefaultHosts as hosts,portableDefaultTrees as trees} from "./candidate-portable-defaults.mjs";
import {defaultValues} from "./candidate-managed-defaults.mjs";
import {portableDefaultsTrial} from "./candidate-portable-defaults-replay.mjs";
const hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Validate the installed evidence for portable default arguments.
 *
 * @param r - Recorded package and application evidence for portable default arguments.
 */
export function portableDefaultKeys(r)
{
	const invalid=readFileSync(new URL("../../tests/fixtures/optional-parameter-consumers/rust-invalid.rs",import.meta.url));
	return portablePackageKeys(r,{
		scope: "installed-portable-optional-parameters"
		, verifier: "52c7c08a849bcfb8a0f83e68983cf1bfdbda4ede"
		, run: 48277193990
		, job: 148209944371
		, contract: defaultValues
		, hosts
		, trees
		, source: "124740b893ef6bccfcedc116075726cbf731f56f5ddeaff7a448dd97c6909635"
		, bounds: s=>Object.fromEntries(Object.entries(hosts).map(([h,{ext}])=>[h,s["verifier:bounds."+ext]]))
		, distribution: "optionalparameters"
		, surface: "optional-parameter"
		, trial: (t,route,pass,rel,packages,sources)=>{
			const c=rel.component;assert.deepEqual([c.declarations,c.authenticatedDefaults,c.bindingIrSha256,c.modelSha256],[7,7,rel.binding,rel.model]);
			for(const k of ["artifacts","bindingIrFile","generatedLean","metadata","componentReceipt"])hex(c[k+"Sha256"]);
			return portableDefaultsTrial(t,route,pass,rel,packages,sources,invalid);
		}
	});
}
/**
 * Register verified positions for portable default arguments.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortableDefaultCells(exact,ledger,read)
{
	const p=ledger.portableDefaults;if(!p)return 0;const name="portable-defaults",b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);assert.equal(p.sha256,"a1c150d4e4fa8449829b09fc9f80c63020f06b8795b8474570c8042cb679114f");
	assert.deepEqual([r.hosted,r.log,r.comparison],[p.hosted,p.log,p.comparison]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);const keys=portableDefaultKeys(r);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
