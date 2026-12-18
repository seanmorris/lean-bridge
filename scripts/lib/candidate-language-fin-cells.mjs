/** @file Admit verified Fin arguments and fields; preserve the direction of observed callback results. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {finLanguages,finLanguageRoutes,finLanguageTrees,languageFinContract} from "./candidate-language-fin.mjs";
import {checkLanguageFinTrace,finOrigin} from "./candidate-language-fin-replay.mjs";

const hash=v=>assert.match(v,/^[a-f0-9]{64}$/u),name="language-fin";
const clients={
	python: ["ca19d2daea8a66624dc40552fc804a4d240344790a41caad91838695b4ad0e4b","16142f12d720e2c41ecc31f55879f22ca3e32151ec5f0c2cb512dd23d8632a66"]
	, ruby: ["43e7bf3b3d0a960cab0dccbfda2391c5101f8cd7bda31b83ec3679a9c83f0fd8","6de6d921390a8bb9269bd84e3fedb54f29e490c0e674700da2bdb07e7de3d98c"]
	, rust: ["1b46f582d4625b991fbe5cad537fe7e9e404e9df1d8c9027a3f5e21707d105bc","e35c5669edaa017cb76e6b1dcb292ffe934b7328d16c4e235cb38319182f699d"]
};
const uploads={
	ordinary: {id: 16198252592,bytes: 154245677,digest: "sha256:e7232dadd3381553627718cde857ec0c53145850c60bc613b231bfc22f662ce0"}
	, reviewed: {id: 16199255918,bytes: 154313663,digest: "sha256:452c5b34598009f4c7b10b6ee003158e78ed48bbc3d2dd22eb3d31cefc50b556"}
};
/**
 * Do not count a second Python interpreter, repeat builds or an app-produced bare bounded reply.
 *
 * @param exact - Other already-admitted installed cases.
 * @param ledger - Candidate and provenance pins.
 * @param read - Immutable compact evidence reader.
 */
export function addLanguageFinCells(exact,ledger,read)
{
	const pin=ledger.languageFin;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.verifier],[1,"installed-language-fin",corpusCandidate,corpusCandidate,finOrigin.verifier]);
	assert.deepEqual(r.hosted,{run: finOrigin.run,job: finOrigin.job,attempt: 1,conclusion: "success",uploads});assert.deepEqual(pin.uploads,uploads);
	assert.equal(r.log,"d5e2a68746551327b54d31b3221b6d3e63383dcfee17f8f8dcdffd97a5ecfef0");
	assert.deepEqual(r.routes.map(x=>x.route),finLanguageRoutes);
	assert.deepEqual(r.routes.map(x=>x.comparison),["d55bdc0d12b6f7e2b8baab91b9fddc2446cbe41eb5de49e7a560f2179f8af672","5ac8cccaa56359e77d34bcf75f9924cd4a2e80b3235820d24203d10efc76cefc"]);
	const refusal=read("language-fin-refusal");assert.equal(sha256(refusal),pin.refusalSha256);assert.equal(pin.refusalSha256,"65d099bf377472d835596968954a07f3e859df92c2eb7794b626a919aded6e77");
	assert.deepEqual(JSON.parse(refusal).rows.map(v=>[v.route,v.refusal.declaration,v.refusal.code]),finLanguageRoutes.map(route=>[route,"ReviewedCallbacks.three","native-refinements-unsupported"]));
	const contract=languageFinContract(callbackFinReviewedIr()),keys=[],archives=new Set();
	for(const route of r.routes)
	{
		assert.equal(route.sourceTree,finLanguageTrees[route.route]);assert.equal(route.sourceSet,"e9506961624599d6335549d4fdf0db88014059ba89a26255fccac2637e24297c");
		assert.deepEqual(route.contract,contract);for(const k of ["receipt","comparison","model","binding","runtime"]) hash(route[k]);
		const {vendor,tools}=route;hash(vendor.lock);hash(vendor.archive);assert.ok(vendor.packages>0 && vendor.files>vendor.packages);
		assert.deepEqual(tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(tools.ruby,/^ruby 3\.3\.12 /u);
		assert.match(tools.cargo,/^cargo 1\.90\.0 /u);assert.match(tools.rustc,/^rustc 1\.90\.0 /u);
		for(const group of [route.packages,route.runs]) assert.deepEqual(Object.keys(group).sort(),Object.keys(clients).sort());
		for(const [h,[source,bounds]] of Object.entries(clients))
		{
			const p=route.packages[h];assert.equal(p.target,finLanguages[h].target);for(const k of ["contract","sourceTree","runtime","model","binding"]) assert.deepEqual(p[k],route[k]);
			for(const k of ["archive","inner","files"]) hash(p[k]);archives.add(p.archive);
			const expected={source,bounds,archive: p.archive,inner: p.inner,registry: vendor.archive};
			if(h==="python")
			{
				assert.equal(route.runs.python.length,2);for(const [i,version] of ["3.11.18","3.12.16"].entries()) checkLanguageFinTrace(h,route.runs.python[i],{...expected,version});
				assert.notEqual(route.runs.python[0].interpreter,route.runs.python[1].interpreter);
			}
			else checkLanguageFinTrace(h,route.runs[h],expected);
			for(const pos of ["callback-parameter","field"]) keys.push([h,"fin",route.route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
		}
	}
	const [a,b]=r.routes;for(const k of ["sourceTree","receipt","comparison","model"]) assert.notEqual(a[k],b[k]);
	assert.deepEqual(a.vendor,b.vendor);assert.equal(archives.size,6);assert.equal(new Set(keys).size,12);
	for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
