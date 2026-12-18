/** @file Replay all six saved route receipts; repeated Perl ABIs and XS operations never become additional field positions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {packetOrigin,packetSpec} from "./candidate-perl-packet-replay.mjs";
import {perlPacketPins} from "./candidate-perl-packet-fields.mjs";
import {perlPacketReceiptKeys} from "./candidate-perl-packet-receipt.mjs";
import {checkRepairedPacketPair,earlierPerlPackets,repairedPacketSources} from "./repaired-perl-packet-builds.mjs";
import {checkStockPacketApplication} from "./stock-perl-packet-evidence.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const modules={compounds: "compound",aliases: "alias",variants: "variant"};
const configs={compounds: ["b2c2fe07c24780e05f4fa103d6b1043ef0d42cdbc5ab54a87c2bb3ea2e14b014","e9aed107dc7452a8bc7546496b964bfb0d4d5634c8278985c5db29ee89cb7c0d"]
	, aliases: ["33d3fa0323b8188c339e7635317274c3bd9fd09a8b3952877c13f93ec60e085a","0903ee353039a86dea77b29063f0729bbbf9f173d8052d050d3bf5a358f1d62d"]
	, variants: ["50fb1b0eae0cd8571f56f64412930822f7e7149753fc144850539a43357cd3c3","043383030bc725068ecd901d8d513846de35fc29fb5dda6a208991890017dcc6"]};
/**
 * Decode the authenticated Perl Packet batch.
 *
 * @param raw - Bytes of the retained receipt.
 * @param digest - Expected digest of the retained evidence.
 */
export function unpackStockPerlPackets(raw,digest)
{
	assert.equal(sha256(raw),digest);const plain=gunzipSync(raw,{maxOutputLength: 5<<20}),r=JSON.parse(plain);assert.equal(plain.toString(),canonicalJson(r));return r;
}
export const packetRoutes=Object.keys(perlPacketPins).flatMap(s=>packetSpec.groups.map(r=>[s,r]));
export const stockPacketControlPin="c33ffb4b6fbce523836d6f1397f1cbe7f2e6ecc757956249c01f2e5c7ab586d6";
export const stockPacketRepairPin="a5f581c94fcf6f6f4d553ac0399821c14c8fd891bb555525c06ae9ee60726243";
export const repairedStockPacketOrigin={run: 49087507029,job: 150996308605};
export const repairedStockPacketVerifier="f424f5d30a61da264d710b6a76855967d9b15843";
const repairedUploads={
	"compounds/ordinary-source": [16667455866,53553287,"8eb5cfbd121980b9ed5364e5b47f73c5e12c4fcedc2cb06b5f56d553e3061f3d"]
	, "compounds/reviewed-ir": [16667181649,54079038,"93aad932377ee1719ff8c840bc807809e12313a50286ff24903b6fe3c0f23d57"]
	, "aliases/ordinary-source": [16667515676,52536120,"19b2f87f7ad13759c67a902d01b1f97d9107f02e8ecd3aeccdc282db01010d3e"]
	, "aliases/reviewed-ir": [16667625208,52815076,"325898a37ad8eb31c0d623de455ea9537bced82c2d82280424b0fc6cd84d37f4"]
	, "variants/ordinary-source": [16667066971,52502073,"1a3bb34223fffed9523e9ba5e7b51eb5a6c4fcc6ce6463e2a79934ca0f481692"]
	, "variants/reviewed-ir": [16666528446,52675922,"85606a1c14cefd4afc3ed61c14b4f9b779f4060cbef791cf0121958336535465"]
};
/**
 * Verify the hosted Perl Packet upload and build log.
 *
 * @param options - Expected upload and hosted build log for one Packet route.
 * @param options.suite - Selected application or signature suite.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.upload - Hosted release upload.
 * @param options.log - Authenticated workflow log.
 */
export function checkStockPacketOrigin({suite,route,upload,log})
{
	const [id,bytes,sha]=repairedUploads[suite+"/"+route];
	assert.deepEqual(upload,{id,bytes,digest: "sha256:"+sha});assert.equal(log,"f217ee2f3434309b3043127079acd15f788379f9437ff7dc72a71acabfa2c00f");
}
/**
 * The stock installer checked each inventory against the payloads. CPAN bookkeeping files can be installation-specific.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param installed - Observed deployment of the published package.
 */
export function compareStockPacketInstalls(control,installed)
{
	assert.deepEqual([installed.suite,installed.route,installed.release,installed.entries,installed.image,installed.interpreters,installed.stock],
		[control.suite,control.route,control.release,control.entries,control.image,control.interpreters,control.stock]);
	const observations=client=>({...client,installs: client.installs.map(({files,...actual})=>{hex(files);return actual;})});
	// Keep actual loaded library hashes even for locally compiled XS, as well as traces, rejections and recovery.
	assert.deepEqual(observations(installed.client),observations(control.client));
}
const seenOnce=(s,v)=>{assert.ok(!s.has(v),"repeated CPAN evidence");s.add(v);};
/**
 * Check the Packet batch against the original release.
 *
 * @param old - Original package record for the same author routes.
 * @param records - Recorded application trials.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function checkPacketBatch(old,records,repair)
{
	const ids=perlPacketReceiptKeys(old),pairs=records.groups;assert.deepEqual([records.scope,records.product],["verified-stock-perl-packet-applications",repair?workshopPackageProduct:corpusCandidate]);
	assert.deepEqual(pairs.map(r=>[r.suite,r.route]),packetRoutes);const roots=new Set(),uploads=new Set(),receipts=new Set(),groups={};let shared;
	for(const r of pairs)
	{
		const {suite,route}=r,ref=old.records[suite][route],verifier=repair?repairedStockPacketVerifier:packetSpec.verifier;
		assert.deepEqual([r.product,r.verifier,r.hosted],[records.product,verifier,{...repair?repairedStockPacketOrigin:packetOrigin,attempt: 1}]);
		const f=p=>readFile(new URL("../../tests/fixtures/"+p,import.meta.url)),inputs={client: {perl: await f(modules[suite]+"-consumers/perl.pl")}
			, bounds: {perl: await f("candidate-perl-packet-fields/"+suite+".pl")}
			, sources: repair?repairedPacketSources(ref.group.sources):ref.group.sources};
		checkStockPacketApplication(r,ref,inputs);const {id,bytes,digest}=r.upload;assert.ok(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(bytes)&&bytes>0);
		assert.match(digest,/^sha256:[a-f0-9]{64}$/u);hex(r.log);seenOnce(uploads,id);seenOnce(receipts,r.release.receipt);
		const common={tools: r.group.tools,log: r.log,interpreters: r.interpreters};if(shared)assert.deepEqual(common,shared);else shared=common;
		(groups[suite]??={})[route]=hash(r.group);
		if(repair)
		{
			checkStockPacketOrigin(r);
			assert.notEqual(id,ref.upload.id);assert.equal(hash(r.cfg),configs[suite][packetSpec.groups.indexOf(route)]);
			assert.equal(r.captures.length,2);const trials=["first","second"].map((p,i)=>({route,pass: p,capture: r.captures[i],release: r.release,clients: {perl: r.originals[p]}}));
			checkRepairedPacketPair(suite,route,ref,r.group,trials,inputs,r.cfg,roots,verifier);
		}else
		{
			assert.deepEqual([r.upload,r.log,r.group,r.captures,r.originals],[ref.upload,old.log,ref.group,[],ref.originals]);
			assert.equal(r.comparison,old.comparison[suite]);
		}
	}assert.deepEqual([roots.size,uploads.size,receipts.size,ids.length],[repair?24:0,6,6,10]);
	for(const r of pairs)assert.equal(r.comparison,hash(groups[r.suite]));return ids;
}

/**
 * Return the ten previously uncredited public fields, never the number of ABIs or calls.
 *
 * @param old - Original package record for the same author routes.
 * @param control - Original installation results used as the comparison baseline.
 * @param installed - Observed deployment of the published package.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function qualifyStockPerlPackets(old,control,installed,occupied)
{
	assert.equal(control.product,corpusCandidate);assert.equal(installed.product,workshopPackageProduct);
	const historical=await checkPacketBatch(old,control,false),ids=await checkPacketBatch(old,installed,true);
	assert.deepEqual(ids,historical);
	installed.groups.forEach((g,i)=>compareStockPacketInstalls(control.groups[i],g));
	assert.equal(ids.length,new Set(ids).size);
	for(const id of ids)assert.ok(!occupied.has(id),"CPAN field already credited: "+id);
	return ids;
}
/**
 * Read the retained Perl Packet receipts and collect their positions.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedStockPerlPackets(bytes,occupied)
{
	const c=unpackStockPerlPackets(await bytes("perl-packet-stock-control.json.gz"),stockPacketControlPin);
	const r=unpackStockPerlPackets(await bytes("perl-packet-stock-installs.json.gz"),stockPacketRepairPin);
	return qualifyStockPerlPackets(await earlierPerlPackets(),c,r,occupied);
}
