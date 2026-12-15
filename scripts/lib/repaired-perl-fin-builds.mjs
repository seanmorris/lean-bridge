/** @file Tie the two Perl author routes to four uncached builds and their original application-produced replies. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionRepliesConfig,optionRepliesReview} from "./candidate-fin-option-replies.mjs";
import {perlFinMatrix} from "./candidate-perl-fin-matrix.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {verifiedPerlFinPositions} from "./successor-perl-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Load the original Perl Fin builds.
 */
export async function originalPerlFinBuilds()
{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/perl-fin-replies-hosted.json",import.meta.url));
	assert.equal(sha256(raw),"4230114330eef6e737fba880e62fd68767671848cecfb921d2bfe69754f6bcbd");
	const r=JSON.parse(raw);assert.equal(verifiedPerlFinPositions(r).length,2);return r;
}
/**
 * Compare the Perl Fin author inputs with the original producer.
 *
 * @param old - Original package record for the same author routes.
 * @param producer - Verified producer receipt.
 */
export function checkPerlFinAuthor(old,producer)
{
	const before=old.report.producer;assert.deepEqual([producer.revision,producer.floor,producer.lean,producer.review,producer.contract,producer.passes],
		[workshopPackageProduct,before.floor,before.lean,before.review,before.contract,before.passes]);
	assert.equal(producer.captures.length,4);const seen=new Set();let i=0;
	for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
	{
		const c=producer.captures[i++],cfg={...optionRepliesConfig(route),targets: {cpan: {module: "LeanBridge::FinReplies",version: "0.001"}}};
		const ref=producer.passes[pass][route];
		assert.deepEqual(c,{
			pass
			, route
			, product: workshopPackageProduct
			, author: c.author
			, output: c.output
			, targets: ["cpan"]
			, cache: {policy: "off",directory: null}
			, config: hash(cfg)
			, review: route==="reviewed"?hash(optionRepliesReview()):null,...ref});
		for(const k of [c.author,c.output])
		{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!seen.has(k),"reused Perl Fin build root");seen.add(k);}
	}
	for(const abi of perlProofConfigs)assert.deepEqual(producer.interpreters[abi].identity,before.interpreters[abi].identity);
}
/**
 * Check the repaired Perl Fin build report against the original release.
 *
 * @param old - Original package record for the same author routes.
 * @param report - Recorded installation results.
 */
export function checkPerlFinRepair(old,report)
{
	checkPerlFinAuthor(old,report.producer);
	assert.deepEqual(perlFinMatrix(report),{status: "passed",installs: 32,failures: []});
	assert.deepEqual([report.samples,report.verdict,report.caller],[old.report.samples,old.report.verdict,old.report.caller]);
	for(const [i,r] of report.runs.entries())
	{
		const p=old.report.runs[i];
		for(const k of ["abi","mode","pass","route","archives","receipt","caller","validChecks","locations","observations"])assert.deepEqual(r[k],p[k],k);
		for(const k of ["component","runtime"])assert.deepEqual([r.traces[k].archive,r.traces[k].operation],[p.traces[k].archive,p.traces[k].operation]);
	}
}
