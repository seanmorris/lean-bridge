/** @file Reinstall each exact scalar-Fin Composer ZIP by public name, without network or a Lean installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {phpDirectSpec,replayPhpDirectRoute} from "./lib/candidate-php-direct-fin-replay.mjs";
import {readPhpFinCaller,strictFinPhp} from "./lib/candidate-php-direct-fin.mjs";
import {composerSignatureImage} from "./lib/stock-composer-signature-callers.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {stockNativePhpFinKeys} from "./lib/stock-native-php-direct-fin-keys.mjs";

const [mode,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&out&&!extra.length);
assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);
const product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?"b0db9431ca9a4570fc9781da5f52aa34e90c85a4":phpDirectSpec.verifier;
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/php-direct-fin.json",import.meta.url)),parent=sha256(raw);
assert.equal(parent,"b917363d2b83a44e32d426369b9ddc300cf23096753694c54c03e8a860569d76");const old=JSON.parse(raw);
const routes=Object.keys(phpDirectSpec.uploads),budgets=Object.fromEntries(routes.map(r=>[r,["php-direct-fin-"+r+"-"+product+"-",256]]));
const ids=repair?{run: 49200761117,job: 151357527353}:{run: old.hosted.run,job: old.hosted.job};
const spec=repair?{...phpDirectSpec,tag: "ci/vo1224-repaired-php-direct-fin/",verifier,uploads: budgets}:phpDirectSpec;
const origin=fetchCandidateTrialOrigin(spec,ids),roots=new Set(),hash=v=>sha256(canonicalJson(v)),records={},groups={},uploads={};
const blob=(rev,p)=>execFileSync("git",["show",rev+":"+p]),original=readPhpFinCaller(blob(product,"tests/php-fin.test.mjs").toString()),boundary=blob(verifier,"tests/fixtures/candidate-direct-fin/bounds.php");
for(const route of routes)
{
	const a=origin.uploads[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
	await withBoundedCandidateArchive(a,null,256,async root=>{
		const v=await replayPhpDirectRoute(root,route,origin,blob,repair?{verifier,roots}:null),prior=old.routes[route],p=v.packages.php;
		if(!repair)
{assert.deepEqual(v,prior);assert.deepEqual(uploads[route],old.hosted.uploads[route]);}
		groups[route]=hash(v.group);const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const pkg=receipt.packages.find(p=>p.target==="php-native"),[archive]=pkg.artifacts;assert.deepEqual([result.receiptSha256,archive.sha256],[v.release.receipt,p.archive]);
		const components=Object.entries(p.libraries).filter(([n])=>/^lib\/libcomponent_[a-f0-9]+\.so$/u.test(n));assert.equal(components.length,1);const component=components[0][1].sha256;
		const stock={};for(const [i,which] of ["original","boundary"].entries())
{
			const weak=i?boundary:original,strict=strictFinPhp(weak),sources={weak: sha256(weak),strict: sha256(strict)};
			const o=v.originals[0].clients["php-native"].observations[i];assert.deepEqual([which,sources.weak,sources.strict],[o.id,o.source,o.strict]);
			const facts={inner: p.manifest,api: p.source,component,sources};
			const call=await reinstallComposer({archive,facts},join(handoff,archive.path),{callers: {weak,strict}},{version: v.group.tools.version,packageReceipt: pkg},"direct-fin-"+which);
			assert.deepEqual([call.phpSha256,call.composerSha256],[p.php,p.composer]);stock[which]={sources,call};
}
		records[route]={...v,stock};console.log(route+": authenticated both C/Composer builds and reinstalled both PHP programs");
	});
}
assert.equal(hash(groups),origin.comparison);if(repair)assert.equal(roots.size,8);else assert.equal(origin.comparison,old.comparison);
const result={product,verifier,parent,scope: "independent-native-php-direct-fin",image: composerSignatureImage,records,uploads,hosted: origin.hosted,comparison: origin.comparison,log: origin.log};
if(repair)stockNativePhpFinKeys(old,result,new Set());
const json=canonicalJson(result);
await writeFile(out,json,{flag: "wx"});console.log("Verified stock PHP direct Fin receipt "+sha256(json));
