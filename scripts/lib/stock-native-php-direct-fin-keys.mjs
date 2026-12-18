/** @file Qualify native PHP Fin only after both PHP programs resolve and run against the exact Composer ZIP. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {portableFinOutput,portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {comparePhpFinLibraries,phpDirectFinTrial} from "./candidate-php-direct-fin-replay.mjs";
import {phpFinOriginal,phpFinBoundary,phpFinTrees,phpFinSettings,repairedPhpFinSources} from "./candidate-php-direct-fin.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=s=>assert.match(s,/^[a-f0-9]{64}$/u);
const producerUploads={
	"ordinary-source": {id: 16713380366,bytes: 105266915,zip: "sha256:24f010bae128f482984d42bc7f2ba711dd147f0ccb4be10ab65b83736f570bd5"}
	, "reviewed-ir": {id: 16713146767,bytes: 105319986,zip: "sha256:30e4a0a7fe8b51f2a9fee34a107bd81931c061d74118c2db1a6ac5fdbee34dae"}
};
/**
 * Compare native PHP Fin calls with their original results.
 *
 * @param history - Original producer records before the repair.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockNativePhpFinKeys(history,r,occupied)
{
	const product=workshopPackageProduct,verifier="b0db9431ca9a4570fc9781da5f52aa34e90c85a4",name=phpFinSettings["php-native"].name;
	assert.equal(hash(history),"b917363d2b83a44e32d426369b9ddc300cf23096753694c54c03e8a860569d76");
	assert.deepEqual([r.parent,r.product,r.verifier,r.scope,r.hosted,r.image],[hash(history),product,verifier,"independent-native-php-direct-fin",{run: 49200761117,job: 151357527353,attempt: 1},composerSignatureImage]);hex(r.log);
	for(const x of [r.records,r.uploads])assert.deepEqual(Object.keys(x).sort(),directFinRoutes);
	const keys=[],roots=new Set(),uploads=new Set(),groups={},archives=new Set(),cfg=hash({schemaVersion: 1,modules: ["NativeFin"],targets: phpFinSettings});
	for(const route of directFinRoutes)
	{
		const {group,release,packages,originals,stock}=r.records[route],p=packages.php,old=history.routes[route],a=r.uploads[route];
		assert.deepEqual(a,producerUploads[route]);uploads.add(a.id);
		assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],[product,verifier,route,repairedPhpFinSources,{"php-native": phpFinBoundary}]);
		assert.deepEqual([release.sourceTree,p.api,p.strict,p.source],[phpFinTrees[route],old.packages.php.api,old.packages.php.strict,old.packages.php.source]);
		comparePhpFinLibraries(packages.c.libraries,p.libraries);assert.equal(packages.c.runtime,p.runtime);
		assert.deepEqual(Object.keys(release.archives).sort(),["c","php-native"]);const [zip]=release.archives["php-native"];
		assert.equal(zip.path,"archives/lean-bridge-fixtures-native-fin-1.0.0-linux-x86_64.zip");assert.equal(zip.sha256,p.archive);archives.add(p.archive);
		assert.equal(originals.length,2);const trials=originals.map((t,i)=>{
			const pass=["first","second"][i],c=t.capture;assert.deepEqual(c,{product,route,pass,tree: release.sourceTree,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["c","php-native"],config: cfg,binding: release.binding,model: release.model,review: route==="reviewed-ir"?portableFinReview:null,runtime: p.runtime,receipt: release.receipt,archives: release.archives});
			for(const id of [c.author,c.output])
{hex(id);assert.ok(!roots.has(id));roots.add(id);}
			return phpDirectFinTrial(t,route,pass,release,packages);
		});
		assert.deepEqual(group.trials,trials);assert.notEqual(trials[0].original,trials[1].original);assert.equal(trials[0].semantic,trials[1].semantic);groups[route]=hash(group);
		assert.deepEqual(Object.keys(stock).sort(),["boundary","original"]);
		const component=Object.entries(p.libraries).find(([n])=>n.startsWith("lib/libcomponent_"))[1].sha256;hex(component);
		for(const [i,which] of ["original","boundary"].entries())
		{
			const weak=i?phpFinBoundary:phpFinOriginal,o={api: p.source,component,stdout: i?portableFinOutput:"php-fin-ok:2028\n"},stages={weak: o,strict: o};
			assert.deepEqual(stock[which],{sources: {weak,strict: p.strict[i]},call: {direct: {[name]: "1.0.0"},resolved: {[name]: "1.0.0","brick/math": "1.0.0"},observations: {installed: stages,relocated: stages},php: group.tools.version,phpSha256: p.php,composerSha256: p.composer}});
		}
		for(const site of ["parameter","result"])
		{const id=["php-native","fin",route,site].join("/");assert.ok(!occupied.has(id));keys.push(id);}
	}
	assert.deepEqual([roots.size,uploads.size,archives.size,hash(groups)],[8,2,2,r.comparison]);return keys;
}
/**
 * Verify the retained native PHP Fin inputs and installation receipt.
 *
 * @param history - Original producer records before the repair.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStockNativePhpFin(history,raw,occupied)
{
	assert.equal(sha256(raw),"627be18dc95680e55f553b9593eb916dd88344ded15901262dbfa62e9b8173c1");
	return stockNativePhpFinKeys(JSON.parse(history),JSON.parse(raw),occupied);
}
