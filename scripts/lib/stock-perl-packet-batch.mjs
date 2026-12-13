/** Replay all six saved route receipts; repeated Perl ABIs and XS operations never become additional field positions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {packetOrigin,packetSpec} from "./candidate-perl-packet-replay.mjs";
import {perlPacketPins} from "./candidate-perl-packet-fields.mjs";
import {perlPacketReceiptKeys} from "./candidate-perl-packet-receipt.mjs";
import {checkRepairedPacketPair,repairedPacketSources} from "./repaired-perl-packet-builds.mjs";
import {checkStockPacketApplication} from "./stock-perl-packet-evidence.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const modules={compounds:"compound",aliases:"alias",variants:"variant"};
const configs={compounds:["b2c2fe07c24780e05f4fa103d6b1043ef0d42cdbc5ab54a87c2bb3ea2e14b014","e9aed107dc7452a8bc7546496b964bfb0d4d5634c8278985c5db29ee89cb7c0d"],
	aliases:["33d3fa0323b8188c339e7635317274c3bd9fd09a8b3952877c13f93ec60e085a","0903ee353039a86dea77b29063f0729bbbf9f173d8052d050d3bf5a358f1d62d"],
	variants:["50fb1b0eae0cd8571f56f64412930822f7e7149753fc144850539a43357cd3c3","043383030bc725068ecd901d8d513846de35fc29fb5dda6a208991890017dcc6"]};
export function unpackStockPerlPackets(raw,digest){
	assert.equal(sha256(raw),digest);const plain=gunzipSync(raw,{maxOutputLength:5<<20}),r=JSON.parse(plain);assert.equal(plain.toString(),canonicalJson(r));return r;
}
export const packetRoutes=Object.keys(perlPacketPins).flatMap(s=>packetSpec.groups.map(r=>[s,r]));
export const stockPacketControlPin="c33ffb4b6fbce523836d6f1397f1cbe7f2e6ecc757956249c01f2e5c7ab586d6";
export const repairedStockPacketOrigin={run:49087507029,job:150996308605};
export const repairedStockPacketVerifier="f424f5d30a61da264d710b6a76855967d9b15843";
/** The stock installer checked each inventory against the payloads. CPAN bookkeeping files can be installation-specific. */
export function compareStockPacketInstalls(control,installed){
	assert.deepEqual([installed.suite,installed.route,installed.release,installed.entries,installed.image,installed.interpreters,installed.stock],
		[control.suite,control.route,control.release,control.entries,control.image,control.interpreters,control.stock]);
	const observations=client=>({...client,installs:client.installs.map(({files,...actual})=>{hex(files);return actual;})});
	// Keep actual loaded library hashes even for locally compiled XS, as well as traces, rejections and recovery.
	assert.deepEqual(observations(installed.client),observations(control.client));
}
const seenOnce=(s,v)=>{assert.ok(!s.has(v),"repeated CPAN evidence");s.add(v);};
export async function checkPacketBatch(old,records,repair){
	const ids=perlPacketReceiptKeys(old),pairs=records.groups;assert.deepEqual([records.scope,records.product],["verified-stock-perl-packet-applications",repair?workshopPackageProduct:corpusCandidate]);
	assert.deepEqual(pairs.map(r=>[r.suite,r.route]),packetRoutes);const roots=new Set(),uploads=new Set(),receipts=new Set(),groups={};let shared;
	for(const r of pairs){
		const {suite,route}=r,ref=old.records[suite][route],verifier=repair?repairedStockPacketVerifier:packetSpec.verifier;
		assert.deepEqual([r.product,r.verifier,r.hosted],[records.product,verifier,{...repair?repairedStockPacketOrigin:packetOrigin,attempt:1}]);
		const f=p=>readFile(new URL("../../tests/fixtures/"+p,import.meta.url)),inputs={client:{perl:await f(modules[suite]+"-consumers/perl.pl")},
			bounds:{perl:await f("candidate-perl-packet-fields/"+suite+".pl")},sources:repair?repairedPacketSources(ref.group.sources):ref.group.sources};
		checkStockPacketApplication(r,ref,inputs);const {id,bytes,digest}=r.upload;assert.ok(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(bytes)&&bytes>0);
		assert.match(digest,/^sha256:[a-f0-9]{64}$/u);hex(r.log);seenOnce(uploads,id);seenOnce(receipts,r.release.receipt);
		const common={tools:r.group.tools,log:r.log,interpreters:r.interpreters};if(shared)assert.deepEqual(common,shared);else shared=common;
		(groups[suite]??={})[route]=hash(r.group);
		if(repair){
			assert.notEqual(id,ref.upload.id);assert.equal(hash(r.cfg),configs[suite][packetSpec.groups.indexOf(route)]);
			assert.equal(r.captures.length,2);const trials=["first","second"].map((p,i)=>({route,pass:p,capture:r.captures[i],release:r.release,clients:{perl:r.originals[p]}}));
			checkRepairedPacketPair(suite,route,ref,r.group,trials,inputs,r.cfg,roots,verifier);
		}else{
			assert.deepEqual([r.upload,r.log,r.group,r.captures,r.originals],[ref.upload,old.log,ref.group,[],ref.originals]);
			assert.equal(r.comparison,old.comparison[suite]);
		}
	}assert.deepEqual([roots.size,uploads.size,receipts.size,ids.length],[repair?24:0,6,6,10]);
	for(const r of pairs)assert.equal(r.comparison,hash(groups[r.suite]));return ids;
}
