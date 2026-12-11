/** @file Inspect optional bounded Perl callback replies, CPAN package graphs and every installed XS trace. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {optionRepliesConfig,optionRepliesReview,optionReplyContract} from "./candidate-fin-option-replies.mjs";
import {perlFinMatrix} from "./candidate-perl-fin-matrix.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";

export const perlFinProduct="c601940973e36c37c08b118f29538180f435b2ae";
export const perlFinOrigin={run: 48887707813,job: 150345802816,verifier: "f39ac795ac651d21931909eb33b19d361c0ffe2c"};
const trees={ordinary: "a45ba1467c21702648e11d533f1720d611c271bd56441fab97a7f9804c88cb2a",reviewed: "db940d14e234b8c64456102912cfa450156da23abf8655268fc646e0041aa505"};
const compiledIr={ordinary: "9befba8b0808909da0a01091ab48523d199a9c3801f3a68cead5694d82aafca3",reviewed: "954fbfee06b1c22c9f506e01bcca7870b23fa9f504d9c9e5904cc0189513036f"};
const hash=v=>sha256(canonicalJson(v)),fixture=n=>readFile(new URL("../../tests/fixtures/candidate-option-fin-consumers/"+n,import.meta.url));
export const perlFinPositions=Object.freeze(["ordinary-source","reviewed-ir"].map(r=>"perl/fin/"+r+"/callback-result"));

/**
 * Independently replay installation and package metadata; do not execute code from a submitted archive.
 * The reader also accepts old records for regression testing, but only the pinned hosted product can earn credit.
 *
 * @param releases - Original receipt directories and first build's archives.
 * @param report - Path to the terminal producer record.
 * @param installs - Per-install original traces.
 * @param revision - Exact producer expected by the caller.
 */
export async function inspectPerlFinBuilds(releases,report,installs,revision)
{
	const raw=await readFile(report),r=JSON.parse(raw),authorBytes=await readFile(join(releases,"author.json"));
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.revision,revision);
	assert.equal(authorBytes.toString(),canonicalJson(r.producer));assert.equal(sha256(authorBytes),r.author);
	const verdict=perlFinMatrix(r),review=optionRepliesReview(),contract=optionReplyContract(review);
	assert.equal(r.producer.lean,sha256(await fixture("ScalarReplies.lean")));
	for(const n of ["valid.pl","boundary.pl"])assert.equal(r.caller[n],sha256(await fixture(n)));
	const events=[],packages={},inventory=["releases/author.json","report.json"];
	for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
	{
		const first=join(releases,"first",route),own=join(releases,pass,route),ref=r.producer.passes[pass][route];
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(own,"package-set-receipt.json"),artifactRoot: first});
		assert.deepEqual([result.receiptSha256,result.archives,receipt.source.treeSha256],[ref.receipt,2,trees[route]]);
		assert.equal(ref.tree,trees[route]);const [component,rt]=receipt.packages;assert.deepEqual(receipt.packages.map(p=>p.role),["component","runtime"]);
		assert.deepEqual(component.requires,[{ecosystem: "cpan",name: rt.name,version: rt.version}]);assert.deepEqual(rt.requires,[]);
		events.push([pass,route,ref.receipt].join(" "));
		for(const n of ["package-set-receipt.json","package-set-receipt.json.sha256"])
		{
			inventory.push(join("releases",pass,route,n));
			if(pass==="second")assert.deepEqual(await readFile(join(own,n)),await readFile(join(first,n)));
		}
		if(pass==="second")continue;
		packages[route]={};
		for(const p of receipt.packages)
		{
			assert.equal(p.target,"cpan");const [a]=p.artifacts;assert.equal(a.sha256,ref.archives[p.role]);
			inventory.push(join("releases",pass,route,a.path));
			packages[route][p.role]=await verifiedPerlDistribution(first,p,"LeanBridge::FinReplies",files=>{
				if(p.role==="runtime")return;
				const binding=files.get("binding-ir.json"),ir=JSON.parse(binding),m=JSON.parse(files.get("model.json")),source=m.sourceIdentity;
				assert.deepEqual([sha256(binding),ref.ir],[compiledIr[route],compiledIr[route]]);assert.deepEqual(m.bindingIr,ir);assert.deepEqual(optionReplyContract(ir),contract);
				assert.deepEqual([m.bindingIrSha256,receipt.profiles[0].bindingIrSha256],[hashBindingIr(ir),hashBindingIr(ir)]);
				assert.equal(source.sourceTreeSha256,trees[route]);assert.deepEqual(source.modules.map(x=>[x.module,x.source.sha256]),[["FinReplies",r.producer.lean]]);
				assert.deepEqual(JSON.parse(source.exportConfigurationSource),{...optionRepliesConfig(route),targets: {cpan: {module: "LeanBridge::FinReplies",version: "0.001"}}});
				assert.equal(source.reviewedBindingIr?.sourceSha256??null,route==="reviewed"?hash(review):null);
				if(route==="reviewed")
				{
					assert.deepEqual(JSON.parse(source.reviewedBindingIr.source),review);
					assert.equal(source.reviewedBindingIr.semanticSha256,hashBindingIr(review));
				}
			});
		}
	}
	events.push("Perl Fin author "+r.author);
	for(const run of r.runs)
	{
		const {pass,route,abi,mode}=run,slug=join(pass,route,abi,mode);
		const {row,abis}=await qualifyPerlTracePair({dir: join(installs,slug),configuration: abi,mode,caller: r.caller["valid.pl"],packages: packages[route]});
		assert.deepEqual(abis[0],abis[1]);const {observations,...facts}=row;assert.deepEqual(observations,r.samples[run.observations]);
		assert.deepEqual(run,{pass,route,abi,receipt: r.producer.passes[pass][route].receipt,archives: r.producer.passes[pass][route].archives,...facts,observations: hash(observations)});
		events.push([pass,route,abi,mode,r.verdict[run.observations].status,run.observations].join(" "));
		for(const n of ["runtime-install","runtime-trace","component-install","component-trace","installed-files","report"])inventory.push(join("report.json.installs",slug,n+".json"));
	}
	events.push("Perl Fin report "+sha256(raw));return {report: r,reportSha: sha256(raw),events,inventory: inventory.sort(),verdict};
}

/**
 * The two signatures qualify only for the exact original run after all cold and moved installations agree.
 *
 * @param r - Independently checked original hosted record.
 */
export function verifiedPerlFinPositions(r)
{
	const h=r.hosted;
	assert.deepEqual([r.scope,r.product,r.report.revision,r.verifier,h.run,h.job,h.attempt],["successor-installed-perl-fin-replies",perlFinProduct,perlFinProduct,perlFinOrigin.verifier,perlFinOrigin.run,perlFinOrigin.job,1]);
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);assert.match(h.log,/^[a-f0-9]{64}$/u);
	assert.equal(hash(r.report),r.reportSha);assert.deepEqual(perlFinMatrix(r.report),{status: "passed",installs: 32,failures: []});
	assert.deepEqual(r.positions,perlFinPositions);return [...perlFinPositions];
}
