/** @file Require a reproduced release, the original stock control, and an independent repaired installation for every signature. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionalParameterExports,optionalParameterTargets} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {portableLiveSettings} from "./candidate-portable-dependent.mjs";
import {managedDefaultPins} from "./candidate-managed-defaults.mjs";
import {livePins} from "./candidate-managed-dependent.mjs";
import {portableDefaultsTrial} from "./candidate-portable-defaults-replay.mjs";
import {portableDependentTrial} from "./candidate-portable-dependent-replay.mjs";
import {portableSignatureHistory,checkPortableSignatureInputs,checkPortableSignatureBuild} from "./repaired-portable-signature-builds.mjs";
import {checkStockPortableSignatures} from "./stock-portable-signatures.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],hosts=["python","ruby","rust"],passes=["first","second"];
const pins={defaults: {
	control: "be3dc723a664edaf834838780000c3dabe741d3cbe2ce4e91c62d08481a9c392"
	, producer: "ba31e6eb6239dcad8810ec121d4f7179f530aefe94a360ef3d59ea8f4d223ed2"
	, installs: "8d88417630046ca8f83bba985c860113a9eac64fdb5c48dfc7ae835a0add132b"
	, log: "b3ddf46b31fcc0f32560e91b6ec0bc983f7058c7b0d0c807752221567b697751"
	, run: 49074028842
	, job: 150953832862
	, uploads: "f9da22d81845719d6d3d8097ad942c611d650e9c862db268283cd71978cd2304"}
, dependent: {
	control: "133a16a98234fa2f17d0a005da928eabe362d5cb5d13ed34cca90530d27ffbe5"
	, producer: "3f81dc957eed914b5d9ec58566a98e1a883130960fe218a917b2b1d21ed63ff4"
	, installs: "2a14a96fd2cf76cdb8de13ca716843437819ce3d3e12ee6acd5f39e1136b2b11"
	, log: "170960745be70cd00318e35e3f663c57dae386cbf28d9d5e8b46a963f045d774"
	, run: 49074991066
	, job: 150956822036
	, uploads: "33ee10b3b2e4a8f004287f9037e8234c4345db22225a7e86bb7ff69208c94d0a"}};
/**
 * Verify the portable signature producer and return positions covered by stock installations.
 *
 * @param suite - Selected application or signature suite.
 * @param control - Original installation results used as the comparison baseline.
 * @param p - Record of the repaired package build.
 * @param installs - Evidence from installed consumers.
 * @param origin - Verified producer and upload identities.
 * @param existing - Positions already credited to other installations.
 */
export async function qualifyStockPortableSignature(suite,control,p,installs,origin,existing)
{
	const old=await portableSignatureHistory(suite),defaults=suite==="defaults",roots=new Set(),groups={};
	assert.deepEqual([p.schemaVersion,p.candidate,p.scope,p.contract,p.log,p.hosted],[1,workshopPackageProduct,"repaired-"+old.scope,old.contract,origin.log,origin.hosted]);
	assert.deepEqual([p.verifier,Object.keys(p.groups).sort(),Object.keys(p.records).sort()],["c9cf8e4de556d62292cf09d52193fafbcff717a7",routes,routes]);
	const uploadKeys=["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"];assert.deepEqual(Object.keys(p.hosted.uploads).sort(),uploadKeys);
	const ids=new Set();for(const k of uploadKeys)
	{
		const a=p.hosted.uploads[k];assert.ok(Number.isSafeInteger(a.upload)&&a.upload>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=(k==="control"?16:220)*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.notEqual(a.upload,old.hosted.uploads[k].upload);ids.add(a.upload);
	}assert.equal(ids.size,5);
	const invalid=defaults?await readFile(new URL("../../tests/fixtures/optional-parameter-consumers/rust-invalid.rs",import.meta.url)):null;
	for(const route of routes)
	{
		const reviewed=route==="reviewed-ir",g=p.groups[route],prior=old.groups[route];groups[route]=hash(g);
		assert.deepEqual([g.route,g.candidate,g.verifier,g.tools,g.bounds],[route,p.candidate,p.verifier,prior.tools,prior.bounds]);
		checkPortableSignatureInputs(suite,old,g.sources);
		const config={
			schemaVersion: 1,modules: [defaults?"Defaults":"DependentFin"]
			,...defaults&&!reviewed?{exports: optionalParameterExports}:{}
			, targets: defaults?Object.fromEntries(hosts.map(h=>optionalParameterTargets[h])):portableLiveSettings};
		assert.deepEqual(Object.keys(p.records[route]).sort(),passes);assert.equal(g.compilations.length,2);assert.equal(g.trials.length,2);
		for(const [i,pass] of passes.entries())
		{
			const r=p.records[route][pass],before=old.records[route][pass],t=r.trial;
			assert.deepEqual([r.packages,t.release],[before.packages,before.trial.release]);
			checkPortableSignatureBuild(g.compilations[i],before.trial,hash(config),reviewed?(defaults?managedDefaultPins.review:livePins.review):null,roots);
			const checked=(defaults?portableDefaultsTrial:portableDependentTrial)(t,route,pass,t.release,r.packages,g.sources,invalid);
			assert.deepEqual(checked,g.trials[i]);assert.equal(checked.semantic,prior.trials[i].semantic);
		}
		assert.notEqual(g.trials[0].original,g.trials[1].original);
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),p.comparison);
	for(const [packet,product] of [[control,old.candidate],[installs,p.candidate]])assert.deepEqual([packet.scope,packet.product,packet.suite],["stock-installed-portable-signatures",product,suite]);
	const earlier=await checkStockPortableSignatures(suite,old,control.rows),keys=await checkStockPortableSignatures(suite,p,installs.rows);
	assert.deepEqual(keys,earlier);assert.equal(keys.length,6);
	for(const [i,row] of installs.rows.entries())for(const [j,a] of row.applications.entries())
	{
		const prev=control.rows[i].applications[j];assert.deepEqual(a.identities,prev.identities);
		for(const [n,t] of a.trials.entries())comparePortableInstalls(a.profile,prev.trials[n],t);
	}
	for(const key of keys)assert.ok(!existing.has(key),"already credited: "+key);return keys;
}
/**
 * Read the installed portable signature receipts and collect distinct positions.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedPortableSignatures(bytes,existing)
{
	const keys=[];
	for(const [suite,pin] of Object.entries(pins))
	{
		const get=async(file,digest)=>{const b=await bytes("portable-"+suite+"-"+file+".json");assert.equal(sha256(b),digest);return JSON.parse(b);};
		const h=await get("install-control",pin.control),p=await get("producer",pin.producer),r=await get("installs",pin.installs);
		assert.deepEqual([p.hosted.run,p.hosted.job,p.hosted.attempt,hash(p.hosted.uploads)],[pin.run,pin.job,1,pin.uploads]);
		keys.push(...await qualifyStockPortableSignature(suite,h,p,r,{log: pin.log,hosted: p.hosted},new Set([...existing,...keys])));
	}
	return keys;
}
