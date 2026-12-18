/** @file Require both Gauge author routes to reproduce their SDK, two installed link interfaces and original field behavior. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {gaugePositions} from "./successor-native-host-fields.mjs";
import {gaugeNative} from "./successor-gauge-contract.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pin="4a964fa045834748593bc1426bbbe0260637f4fa44c64a3667d179c23885d13e",hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const gaugeConfigHashes={c: {ordinary: "0bacdb4461c308379d9f32ee83c88e00eae3b3ef2ff5b434d9218042011592c7",reviewed: "2913204254521f16a5d30ce7896cb770463c360968a7bb38684a2169f3dc73ce"}
	, cpp: {ordinary: "ece49b6e977782b951f6330027426441600f88c7beb41946078a514aef76bc28",reviewed: "602ca7dde454037d3f245c6d8f5c8e8436b2624abd21b2e688f200d8a68896c3"}};
/**
 * Load the original Gauge SDK evidence.
 */
export async function originalGaugeSdk()
{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/native-host-fields-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);
	const h=JSON.parse(raw);assert.deepEqual(gaugePositions(h.passes),h.positions);assert.equal(h.positions.length,4);return h;
}
/**
 * Compare one Gauge SDK rebuild with its original release.
 *
 * @param history - Original producer records before the repair.
 * @param pass - First or second isolated build.
 * @param entry - Package entry to inspect.
 * @param build - Compiler output under review.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkGaugeRebuild(history,pass,entry,build,roots)
{
	assert.equal(hash(history),pin);assert.ok(["first","second"].includes(pass));
	const {row,trial,selected,root}=entry,{host: h,route}=row,prior=history.passes[pass].find(v=>v.row.host===h&&v.row.route===route);assert.ok(prior);
	assert.deepEqual([row,selected],[prior.row,prior.selected]);
	assert.deepEqual(build,{
		pass
		, route
		, host: h
		, product: workshopPackageProduct
		, root
		, author: build.author
		, output: build.output
		, targets: [h]
		, cache: {policy: "off",directory: null}
		, config: gaugeConfigHashes[h][route]
		, review: route==="reviewed"?gaugeNative[h].review:null
		, tree: row.tree
		, binding: row.binding
		, receipt: row.receipt
		, archive: row.archive.sha256});
	for(const k of [root,build.author,build.output])
	{hex(k);assert.ok(!roots.has(k),"reused Gauge build directory");roots.add(k);}
	for(const k of ["archive","caller","manifest","receipt","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
		assert.deepEqual(trial[k],prior.trial[k]);
}
