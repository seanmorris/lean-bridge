/** @file Accept only independently installed C/C++ SDKs from their pinned hosted jobs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeSiteControl} from "./repaired-native-site-builds.mjs";
import {repairedSiteOrigin,repairedSitePositions} from "./repaired-native-site-installs.mjs";
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
export const repairedNativeSitePins={
	"recursive-field": {receipt: "7c893db6721df98bc1197b1a7806c3af9e48a909924701d0b9b6dfa25552b446"
		, hosted: {
			run: 49041969703
			, job: 150850276960
			, attempt: 1
			, upload: 16645159226
			, bytes: 212864197
			, digest: "sha256:89119b46631fb5402b6c2647ca072a6ff7a537f149e317a3f3c1ad599d24a33f"
			, log: "c93b2c530bc3a8c44c98e5540dd8ed43575df442c384b5b52ccbc91704e61f08"}}
	, "fin-callback-reply": {receipt: "f2161d7139617cc0fca52de45f91a3b152a8572f146ba054e029905b17404e7f"
		, hosted: {
			run: 49038449393
			, job: 150838815283
			, attempt: 1
			, upload: 16644875464
			, bytes: 211547874
			, digest: "sha256:e5a1077b964d821f867c5f732ab366105b97a18d2b23db580c0bfa3d7e40bd91"
			, log: "4cdc086ab903c2856358f4983fa5430f95dedeb92b366edcf5f2f47abed5180f"}}
	, "fin-callback-input": {receipt: "176b23f4b3632a18b21d9f29043992beaa683b3859e3cbdab9a4c5b79c4d68f0"
		, hosted: {
			run: 49034543396
			, job: 150826167252
			, attempt: 1
			, upload: 16642398315
			, bytes: 211689444
			, digest: "sha256:44ab202127e4e93e119100c44587abaa8a620956af764fa2859bbccaf1a82df7"
			, log: "3fc0b3b62bb9e05c76f189552cc0d710ea6063c9cffeb0152614d5ace51371cc"}}
	, lists: {receipt: "1438a0f59262e3c9455e5401dc53c3b6139394131382440267f20c012c101b7e"
		, hosted: {
			run: 49032377902
			, job: 150819166704
			, attempt: 1
			, upload: 16641679427
			, bytes: 213166469
			, digest: "sha256:372a3cc9a640e866c11c2f1ce7d6c9380799ba8bfc59a0ce6031a3eaf01b9493"
			, log: "e70687379bb3dd0943fc31b02f3e3116c9e0268c5533a773daebbb89ebed0d5a"}}
	, aliases: {receipt: "ca0c56c2f1f765fe147f94f9601519e35eab19ce0d2c7562720c018cafdf5fa4"
		, hosted: {
			run: 49031425941
			, job: 150816095642
			, attempt: 1
			, upload: 16641072816
			, bytes: 212502222
			, digest: "sha256:90842e5acd8c9ae24283a315dc85d4e8474fe625604eb30285a212a4cc420382"
			, log: "5a934b442fbb9eb2348beebfab889404bb8bb1b4a0ebd18152600e2a5cb2658e"}}
	, "subtype-field": {receipt: "a1c44f17c5f6493f25799aae4fe0fdaf72dc756d915d95cdd326d87bf8121952"
		, hosted: {
			run: 49030371040
			, job: 150812672540
			, attempt: 1
			, upload: 16641450588
			, bytes: 218926030
			, digest: "sha256:c46429d19ac1715706a8225a2b5d5ebd2b10e5689a15e0c664d91c5725d77044"
			, log: "9da096df68ccc279c9adc4adc027fa5b44c26aca45512ce32573e50d5f9fa30d"}}
	, "fixed-fin": {receipt: "c9dc2adacaca76148b1d1062c5516bb2ea86ddcb9e12f0bd3da90f4a463bd31c"
		, hosted: {
			run: 49030089952
			, job: 150811768312
			, attempt: 1
			, upload: 16640921485
			, bytes: 211397611
			, digest: "sha256:a81d1cb5f1da206eed4b1b584d1d1a965c4e3085230a5ceb744b13e7a7b814d4"
			, log: "da73e27bb60b746c6a0f90e359db7f3e3d6359bf17351c2b9275e366ca3afd4b"}}
	, "nested-records": {receipt: "cf2747f4efabd8cf3fc0bfd8a07818d13bd6a1cb9b404d9ed7f2fd9da6cb6217"
		, hosted: {
			run: 49026836366
			, job: 150801243375
			, attempt: 1
			, upload: 16639612742
			, bytes: 212236064
			, digest: "sha256:e5b81b926fe717a6fda0445377bb254d4c4787b683eefaa908bb7b0b4421be96"
			, log: "a8973029c7cd681317a5bda0d78e3ef3c112b03ff53be93d29f685d3dca270ed"}}
	, specializations: {receipt: "2ed38e5e56e67d41cb629c679e8866a52693cbb418f9cd84fcd611405c4c15ca"
		, hosted: {
			run: 49028087530
			, job: 150805299381
			, attempt: 1
			, upload: 16639169359
			, bytes: 211537912
			, digest: "sha256:8a8019d21618017fe8b1da439a7319230b58633468b3581acac940ed21acd9b2"
			, log: "e54b314dd550fa9d1338b479f62ee2de88dd33bd40dde9a3c30f0a733505fd10"}}
	, "subtype-scalar": {receipt: "434433170e8ed4e57a86667c9bb825edfc846ea84b9fcce083a84c8e0a00eaf9"
		, hosted: {
			run: 49029205600
			, job: 150808893170
			, attempt: 1
			, upload: 16640084733
			, bytes: 212083032
			, digest: "sha256:b0e979d1654de5fdb9b6d5fe338b1f371997fecf71257b8425df3f8680c3fe97"
			, log: "06c6f5ea0bcecd94d52912e03515e2eca8b0ff7f26606fa116bc392b88db52a8"}}
};
/**
 * Verify the hosted C and C++ applications for one SDK suite.
 *
 * @param suite - Signature or application suite selected by the ledger.
 * @param raw - Unparsed bytes of the retained receipt.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function installedNativeSiteInventory(suite,raw,occupied)
{
	assert.ok(Object.hasOwn(repairedNativeSitePins,suite));const {receipt,hosted}=repairedNativeSitePins[suite];
	assert.equal(sha256(raw),receipt);const r=JSON.parse(raw);assert.deepEqual(r.hosted,hosted);assert.equal(r.image,image);
	const old=await nativeSiteControl(suite);assert.deepEqual(r.rows,old.rows);
	const ids=await repairedSitePositions(r,suite,repairedSiteOrigin(suite,hosted.run,hosted.job));
	for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
