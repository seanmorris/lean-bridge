/** @file Reconstruct the CPAN callback verdict from the complete set of observed installations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {optionRepliesReview,optionReplyContract} from "./candidate-fin-option-replies.mjs";
import {finReplyStatus} from "./candidate-perl-fin-verdict.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const digest=x=>assert.match(x,/^[0-9a-f]{64}$/u);
const keys=(v,ks)=>assert.deepEqual(Object.keys(v).sort(),ks.toSorted());
/**
 * Independently reject missing or repeated installs, swapped source routes, forged explanations,
 * unbound interpreter/XS identities, and observations not backed by any installation.
 *
 * @param receipt - Original combined verifier record.
 */
export function perlFinMatrix(receipt)
{
	const {producer,caller,runs,samples,verdict}=receipt,roles=["runtime","component"];
	assert.deepEqual([receipt.schemaVersion,receipt.scope],[1,"installed-perl-optional-fin-boundaries"]);
	assert.equal(sha256(canonicalJson(producer)),receipt.author);assert.equal(receipt.revision,producer.revision);
	assert.match(producer.revision,/^[0-9a-f]{40}$/u);assert.equal(producer.schemaVersion,1);
	assert.equal(producer.floor,"2.38");assert.ok(/^glibc 2\.(\d+)$/u.test(producer.glibc)&&Number(producer.glibc.split(".")[1])>=38);
	assert.deepEqual(producer.contract,optionReplyContract(optionRepliesReview()));assert.equal(producer.review,sha256(canonicalJson(optionRepliesReview())));digest(producer.lean);
	keys(caller,["valid.pl","boundary.pl"]);Object.values(caller).forEach(digest);
	keys(producer.passes,["first","second"]);assert.deepEqual(producer.passes.first,producer.passes.second);
	keys(producer.passes.first,["ordinary","reviewed"]);
	const {ordinary,reviewed}=producer.passes.first;assert.notEqual(ordinary.tree,reviewed.tree);assert.notEqual(ordinary.receipt,reviewed.receipt);
	for(const route of [ordinary,reviewed])
	{
		keys(route.archives,roles);[route.tree,route.ir,route.receipt,...Object.values(route.archives)].forEach(digest);
	}
	keys(producer.interpreters,perlProofConfigs);
	for(const abi of perlProofConfigs)
	{
		const i=producer.interpreters[abi];assert.equal(i.configuration,abi);assertCheckedRecordPerlIdentity(abi,i.identity);digest(i.executableSha256);
	}
	assert.equal(new Set(Object.values(producer.interpreters).map(i=>i.executableSha256)).size,perlProofConfigs.length);
	const seen=new Set(),used=new Set(),failures=[];
	for(const r of runs)
	{
		assert.ok(["first","second"].includes(r.pass)&&["ordinary","reviewed"].includes(r.route)&&perlProofConfigs.includes(r.abi)&&perlProofModes.includes(r.mode));
		const key=[r.pass,r.route,r.abi,r.mode].join("/");assert.ok(!seen.has(key),"Duplicate installation: "+key);seen.add(key);
		const build=producer.passes[r.pass][r.route];assert.equal(r.receipt,build.receipt);assert.deepEqual(r.archives,build.archives);
		assert.deepEqual(r.interpreter,producer.interpreters[r.abi]);assert.equal(r.configuration,r.abi);assert.equal(r.caller,caller["valid.pl"]);
		assert.deepEqual(r.locations,["initial","relocated"]);assert.equal(r.validChecks,9);digest(r.files);
		keys(r.traces,roles);for(const role of roles)
		{
			const t=r.traces[role];assert.equal(t.archive,build.archives[role]);digest(t.trace);digest(t.receipt);
			assert.equal(t.operation,r.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
		}
		assert.ok(Object.hasOwn(samples,r.observations));used.add(r.observations);
		if(verdict[r.observations]?.status!=="passed")failures.push(key);
	}
	assert.equal(seen.size,2*2*perlProofConfigs.length*perlProofModes.length);
	keys(samples,[...used]);keys(verdict,[...used]);
	for(const [hash,sample] of Object.entries(samples))
	{
		assert.equal(sha256(canonicalJson(sample)),hash);assert.deepEqual(verdict[hash],finReplyStatus(sample));
	}
	return {status: failures.length?"blocked":"passed",installs: seen.size,failures};
}

/**
 * Attach the verified diagnosis to its two existing positions. Repeated installations are not new cells.
 *
 * @param raw - Exact local diagnostic from the frozen release archives.
 * @param pin - Reviewed digest.
 */
export function frozenPerlFinReplies(raw,pin)
{
	digest(pin);assert.equal(sha256(raw),pin);const r=JSON.parse(raw);assert.equal(r.revision,corpusCandidate);
	const result=perlFinMatrix(r);
	const affectedPositions=["ordinary-source","reviewed-ir"].map(k=>"perl/fin/"+k+"/callback-result");
	return {receipt: "perl-option-fin-boundaries",sha256: pin,...result,contributesInstalledRows: 0,affectedPositions};
}
