/** @file Match direct application-function and Ticket callback sites to public calls in the three installed SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {leasedClosureFieldReviewedIr} from "../../tests/helpers/owned-aggregate-fixture.mjs";
import {managedExchangeContract,exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";

export const functionsProduct="c601940973e36c37c08b118f29538180f435b2ae",functionsHarness="15e9028eb93e37dcbd9ebddb91cfa022d9c49418";
export const functionsTitle="installed native and Wasmtime packages forward the actual application function on both author routes";
export const functionsTest="tests/helpers/c-wit-application-installed.mjs",functionsHosts=["c","cpp","wit-wasi"],functionsRoutes=["ordinary","reviewed"];
export const functionsTrees={ordinary: "633f04dc4cfdb1a48928e1ff6fd56aca82c0edfb0ac8762a60f85c172a156472",reviewed: "09727ad7f8181bdb4bcc3da507f86b504391db3202f0f7554640fa3e7c85648f"};
export const functionsAuthor="a758f8e7a4210d99fe965aa06c4b42006df3c087c70f2bde8d0e1403c30a98fb";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/** The repaired checkout contains the approved stock test itself; no second checkout supplies consumer code. */
export const nativeFunctionProductInputs=Object.freeze({
	src: "66444f7b1a66bcb593dc2e86498a838187ef2b41"
	, schema: "cfc23725515236993e028ee0277725177422e903"
	, "tests/fixtures": "6096402044ebd915f0f932fe5016f9af9b19d110"
	, [functionsTest]: "30ff509a9645488c11da846e826ca7d01f8fd3f4"
	, "tests/helpers/staged-quote-project.mjs": "0ad50df2bb4d0b0399da67074b63513e410f05a3"
	, "tests/helpers/owned-aggregate-fixture.mjs": "d60bff77d3084189bb72af7a48fa6eac70d8203b"
	, "tests/helpers/owned-native-relocation.mjs": "4c20e5543fa94ca28b76378c4ef8fe7907363552"
	, "tests/helpers/pkg-config-arguments.mjs": "d0a16baf0236dd1b3f69f17a6eeb99eb80ecacd8"
	, "tests/helpers/stock-native-callers.mjs": "c6d3364b9f27f8d26f898c6db141af506fc7991d"
	, "tests/helpers/stock-tariff-sdk.mjs": "0a1c39a5855a8a6fbaa9ac9cc7ddf7de24408cc5"
	, "tests/helpers/copied-fixture-install.mjs": "c01dee025240773845c4cffedfadb39f65e819e4"
});
const publicSources={
	"tariff-application-function.c": "d2240c0516ed4f10e0422526dfc3dc3deb64b865bb246c66ff116217f881c4fe"
	, "tariff-ticket-exchange.c": "80148c21e2a039d0fe36d35bb60f521cf6810e08eccc3409dc61de7ab938ace9"
	, "tariff-application-observer.c": "68f030399c5f022c1846964c872e67927a17ee97f84307146d895f2b80d7cbb6"
	, "tariff-application.cpp": "2b60b91cd0cea6bf6a02ed098255835ce63b44f726d2b4b7aa21473eba1f779c"
	, "tariff-cpp-probe.cpp": "a3b8242370c8225e4e760f9f6eee302959deb097aa481a76df2df3da9cb9625f"
};
const expected=cpp=>(cpp?["expired","forwarded:42","forward","after-failure:43","nested","ticket:42:43","ticket42","ticket:71:72","ticket71","fresh","identities:1,1,1,1,1,1,0"]:["expired:1","forward:1","reply:1","nested:1","failure:1","control:1","exchange:42:43","ticket42:1","exchange:71:72","ticket71:1","afterShutdown:0"]).join("\n");
/**
 * Verify both toolchains executed the unmodified public consumer and resolved the intended SDK at every move.
 *
 * @param row - One producer observation.
 * @param m - Manifest from the actual installed tarball.
 * @param read - Additionally compare original public Git sources during initial receipt replay.
 */
export function checkFunctionsDeployment(row,m,read)
{
	const host=row.target,cpp=host==="cpp",wit=host==="wit-wasi",out=expected(cpp);assert.ok(functionsHosts.includes(host));
	const names=cpp?["tariff-application.cpp","tariff-cpp-probe.cpp"]:["tariff-application-function.c","tariff-ticket-exchange.c","tariff-application-observer.c"];
	const src=Object.fromEntries(names.map(n=>[n,publicSources[n]]));
	if(read)for(const n of names)assert.equal(sha256(read("tests/fixtures/structured-types/"+n)),src[n]);
	if(cpp)src["CMakeLists.txt"]=row.deployment.cmakeSha256;
	assert.deepEqual(row.sources,src);assert.equal(row.output,out);hex(row.deployment.cmakeSha256);
	const files=Object.keys(m.files).filter(p=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)).sort();assert.equal(files.length,wit?6:5);
	for(const f of files)hex(m.files[f].sha256);
	assert.ok(files.includes("lib/libgmp.so.10")&&files.includes("lib/liblean_bridge_native.so")&&files.includes("lib/libleanshared.so"));
	assert.equal(files.filter(p=>/^lib\/libcomponent_[0-9a-f]{20}\.so$/u.test(p)).length,1);if(wit)assert.ok(files.includes("lib/libwasmtime.so"));
	assert.equal(row.clientSha256,row.deployment.binaries.pkgConfig);assert.deepEqual(Object.keys(row.deployment.binaries).sort(),["cmake","pkgConfig"]);
	assert.deepEqual(Object.keys(row.deployment.stages).sort(),["installed","moved","reoccupied"]);
	assert.deepEqual(Object.keys(row.methods).sort(),["cmake","pkgConfig"]);
	for(const [method,id] of Object.entries(row.deployment.binaries))
	{hex(id);assert.deepEqual(row.methods[method],{clientSha256: id,output: out});}
	for(const [stage,methods] of Object.entries(row.deployment.stages))
	{
		const sdk=stage==="installed"?"installed sdk":"moved sdk",providers=Object.fromEntries(files.map(p=>[basename(p),{file: sdk+"/"+p,sha256: m.files[p].sha256}]));
		assert.deepEqual(Object.keys(methods).sort(),["cmake","pkgConfig"]);
		for(const obs of Object.values(methods))assert.deepEqual(obs,{providers,stdout: sha256(out+"\n")});
	}
}
/**
 * Inspect original closed package sets plus both author and all three downstream observations.
 *
 * @param folder - One independent build.
 * @param read - Original input reader.
 * @param blobs - Physical archive location for a deduplicated second build.
 */
export async function inspectNativeFunctions(folder,read,blobs=folder)
{
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),functionsTitle);
	const json=async p=>{const b=await readFile(join(folder,p)),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;};
	const pair=await json("reports/pair.json");assert.deepEqual(pair.map(v=>v.route),functionsRoutes);
	const review=leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true}),contract=managedExchangeContract(review),rows=[];
	for(const route of functionsRoutes)
	{
		const dir=join("sets",route),from=join(blobs,dir);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,dir,"package-set-receipt.json"),artifactRoot: from});
		const model=await json(join("author",route,"model.json")),mc=managedExchangeContract(model.bindingIr);assert.deepEqual(mc,contract);
		assert.equal(exchangeBindingHash(model.bindingIr),model.bindingIrSha256);
		assert.deepEqual([model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256],[functionsTrees[route],functionsTrees[route]]);
		assert.equal(model.sourceIdentity.exportConfigurationSource,canonicalJson(await json(join("author",route,"lean-bridge.exports.json"))));
		assert.deepEqual(model.sourceIdentity.modules.filter(v=>v.module==="Owned").map(v=>[v.source.path,v.source.sha256]),[["Owned.lean",functionsAuthor]]);
		assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="ordinary"?null:canonicalJson(review));
		if(route==="reviewed")assert.deepEqual(await json("author/reviewed/api.binding-ir.json"),review);
		assert.deepEqual(receipt.packages.map(p=>p.target).sort(),functionsHosts);assert.equal(result.archives,3);
		const both=pair.find(p=>p.route===route);assert.equal(both.receiptSha256,result.receiptSha256);assert.equal(both.reports.length,3);
		for(const pkg of receipt.packages)
		{
			const host=pkg.target,r=await json("reports/"+route+"."+host+".json"),[a]=pkg.artifacts;
			const {route: rt,receiptSha256,...reported}=r;assert.deepEqual(both.reports.filter(p=>p.target===host),[reported]);
			assert.deepEqual([rt,receiptSha256,r.archive,r.runtimeIdentity,r.bindingIrSha256,r.leanSourceSha256],[route,result.receiptSha256,a,pkg.runtimeIdentity,model.bindingIrSha256,functionsAuthor]);
			assert.deepEqual([pkg.ecosystem,pkg.name,pkg.version,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,a.path],[host,"tariff-quotes","1.0.0","native-library-v1","component","embedded",[],1,"archives/tariff-quotes-1.0.0-"+host+".tar.gz"]);
			const files=readClosedPackageTarGz(await readFile(join(from,a.path)),{root: basename(a.path,".tar.gz")}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
			assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
			for(const [p,d] of Object.entries(m.files))
			{const b=files.get(p);assert.deepEqual({sha256: sha256(b),bytes: b.length},d,p);}
			const share="share/lean-bridge/";assert.deepEqual(JSON.parse(files.get(share+"component/model.json")),model);
			assert.deepEqual(JSON.parse(files.get(share+"component/binding-ir.json")),model.bindingIr);assert.equal(sha256(files.get(share+"runtime.json")),pkg.runtimeIdentity);
			assert.deepEqual([m.ecosystem,m.runtimeIdentity,m.bindingIrSha256,m.glibcMinimumVersion],[host,pkg.runtimeIdentity,model.bindingIrSha256,"2.38"]);
			assert.deepEqual([m.name,m.version,m.kind,m.pkgConfig],[pkg.name,pkg.version,host==="wit-wasi"?"lean-bridge-owned-wit-package":"lean-bridge-native-"+host+"-package",pkg.name+(host==="wit-wasi"?"-wit":"")]);
			assert.equal(r.reviewedSourceSha256,route==="reviewed"?hash(review):null);
			if(host==="wit-wasi")assert.deepEqual([m.componentSha256,r.componentSha256],[sha256(files.get("component/tariff-quotes.wasm")),m.componentSha256]);
			checkFunctionsDeployment(r,m,read);files.clear();
			rows.push({route,host,tree: functionsTrees[route],model: hash(model),binding: m.bindingIrSha256,receipt: result.receiptSha256,archive: a,runtime: pkg.runtimeIdentity,manifest: sha256(raw),contract,report: hash(r)});
		}
	}
	assert.equal(new Set(rows.map(v=>v.archive.sha256)).size,6);
	for(const host of functionsHosts)assert.equal(new Set(rows.filter(v=>v.host===host).map(v=>v.runtime)).size,1);
	return rows;
}
