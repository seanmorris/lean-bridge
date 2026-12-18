/** @file Anchor Wasmtime site results to their own original job, author calls, hosted events and deployed applications. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkRecursiveWitBuilds} from "./repaired-recursive-wit-builds.mjs";
import {recursiveConsumerImage} from "./repaired-recursive-wit-consumer.mjs";
import {checkWitSiteConsumers,repairedWitSiteLane} from "./repaired-wit-site-consumers.mjs";
import {verifiedWitSpecialPositions,witValueUploads} from "./successor-wit-specializations-replay.mjs";
const refs={
	"specialized-wit": ["specializations","8beda0093f870fa5e895e00fa6bbfd98c29f9fe44da4d225b1a85d7b1fbd7643"]
	, "fixed-fin-wit": ["fixed-fin","dac69dce8005274d35b080cd64e32aeb0305a569595b103bdb07607d88978d08"]
	, "fields-wit-aliases": ["aliases-fields","fb3850a22244f1873f26cd35bde72a89430f7b96bac09d36d67a288f48c28fa5"]
	, "fields-wit-lists": ["lists-fields","938061fb4edbfc87e0da719fa38f2a5042d83731bd931c745bdf3149beada2bc"]
	, "fields-wit-variants": ["variants-fields","7c1c7a1267ca76c586477873631ee509311e7047c25a25ef5cbb51bde329a285"]
	, "values-wit-subtype": ["subtype","fdaa2d47b1685fac6fd0dafdacdebe505a1df00204b8fd6016b294489df0a0c1"]
	, "values-wit-fin-field": ["fin-field","41f9ade53a7650033a078b1a5731402765f6512a4893b88278c194c7bd3e110b"]
	, "values-wit-subtype-callback": ["subtype-callback","1eb73020c48a358c1fa4358860e878b70c7e38e23a15aa6adbc40d74bf884cf2"]
	, "values-wit-fin-callback": ["fin-callback","fa8564e1c31ec36bb08b43c446fa0fe78ec20361fc7e3b7673dc2954b5b82c65"]
	, "values-wit-fin-reply": ["fin-reply","6868000e7c0d645d99df0a4971c7ea840081b6a04eae22ab4955a2e8163d9ee0"]
	, "values-wit-recursive-field": ["recursive-field","67847b78a95b10128b9946b989c74ccf9336647eaf4f9de104295ae87a513b1d"]
};
export const installedWitSitePins={
	"values-wit-recursive-field": {
		stem: "recursive-field"
		, control: "2b23cb951e956ac7cf79671709ed887005e9b4db5b2b6512b96b706da75766f3"
		, receipt: "42c77e95d20016471db56a0465ece03af6d542c8dc7840437a06fa7894b944f4"
		, hosted: {run: 49045573206,job: 150862033497,attempt: 1,upload: 16647102795,bytes: 119917502,digest: "sha256:5125d226e6ad1c3ae5a070f0175237a495f7f24d303a285bd6df298dee44631d",log: "057e2fb1aeadfdbe9950f4fec4f0a26ba6abed0d9c2f5e46ab45075ac443d07e"}}
	, "values-wit-fin-reply": {
		stem: "fin-reply"
		, control: "e86a1e6ea5b6ef422666a267e57ce45d8c2c518261a4fa3aa76402e72b0d47ba"
		, receipt: "b2317645384a00cf4dfc4b3ed6ab7a056891c8a6f6ab2ac85200d0babd6d6113"
		, hosted: {run: 49045005518,job: 150860152209,attempt: 1,upload: 16646752573,bytes: 118741227,digest: "sha256:5d1421155f352111d6265af462eec763c1ab077c41a9ac9736808334cd77a969",log: "573f5bd4b702f56953dd6e0036c333779ef1c209ef591504d497abf123acf1d2"}}
	, "values-wit-fin-callback": {
		stem: "fin-callback"
		, control: "3b6e3fb5f1d92ad9576acc674e60f4a10e6e651aac3c4108fa0367051f20e321"
		, receipt: "ec1e47fde12396e1198d9c24afc9667b664232afef292dfeafbbaad065921687"
		, hosted: {run: 49043546422,job: 150855362286,attempt: 1,upload: 16646486628,bytes: 118879580,digest: "sha256:dc38d23b77f9dd8ed477419402143a198d3c7ea2e5690d451a2238fd7dd76684",log: "cd7df9aa79f69705c1faccf0667f881a9a2e7573390b41374bd70092464c007c"}}
	, "values-wit-subtype-callback": {
		stem: "subtype-callback"
		, control: "bff919802f92ef99d380cb29dffa189acf60c1e392c886f252bfdb803bfe1aad"
		, receipt: "928770b0eb2ed670f8b9f6690c260ce89a61919be3a8a3b1918797a7d0459e73"
		, hosted: {run: 49042907425,job: 150853330339,attempt: 1,upload: 16646356328,bytes: 119041922,digest: "sha256:1546627fdf811bf3e48ef369bc5007c499197ec7ccded8811e9b179d1ad60e95",log: "bfe1168b5253bd2b6dfb2ea3523517aedf5704af4c14bcaec94a0a59bd9735e1"}}
	, "values-wit-fin-field": {
		stem: "fin-field"
		, control: "36997dca089260e4e9d25c52d57e14820eef343fb6292a863669e3f0a6e49071"
		, receipt: "993ad5a7315ec97805ab92c11c9e07b5f222610a703bbe739ea79d6a9a893612"
		, hosted: {run: 49041338255,job: 150848225559,attempt: 1,upload: 16645242424,bytes: 119112665,digest: "sha256:42aaac744812934ec68488512a2bcab99711d65a0bf0761487e4e892624c13ff",log: "589b727815f543d8f50da02cb9553a3ae1bcfe5c486404d0b3bfa8b72f971313"}}
	, "values-wit-subtype": {
		stem: "subtype"
		, control: "5d3318fa53e9194c73a389f9dcca857a483eed6d22a17352a9dd2fc5c8043b3f"
		, receipt: "d1fd1d0c512c5a6a4ebe81d33e7408a812aa03d5df2faa52de56b6cc5baffb62"
		, hosted: {run: 49039745289,job: 150843038770,attempt: 1,upload: 16644747807,bytes: 119174180,digest: "sha256:cf743305b9ac8e0e4303b8baa355e96872fc71cd81cf3b121e35d9113ebde3b8",log: "efc5c26c0b614fbb5dda4e08503d335d32ffeb84d703dd282bbd5a09b5662d84"}}
	, "fields-wit-variants": {
		stem: "variants"
		, control: "ebce687dfa48cb8a273be36557c05ef1bf7325c0b3c72b3a9292f700663f484a"
		, receipt: "78996f347ae2d0576a22bbb326780ead91c75a0678aa9221810f61f5c32cf718"
		, hosted: {run: 49038808566,job: 150839998039,attempt: 1,upload: 16644351910,bytes: 123102317,digest: "sha256:e7aedc1582b0b289d8a59142a76a1ec5ea607835e1201927de5db62eb41f0e3f",log: "d758b11176e21fad0c1aafce61fab6c5c8edf7bdf3ad43b3809e4912b535e181"}}
	, "fields-wit-lists": {
		stem: "lists"
		, control: "32b9b063155063ed0cf30236daea214bc22648d6e9442c73befbca7cc1181055"
		, receipt: "7816ff3dcfbd04dd6be70af8536ca74d98d036bb2bf91fd843fe529084fd5d6e"
		, hosted: {run: 49037797764,job: 150836703339,attempt: 1,upload: 16643527634,bytes: 120186797,digest: "sha256:f07a2409909840b19ccd70adae930ba90cc66412b64395375859bb569b5c8751",log: "df02ae1bff58d4ee6ad2562c5c7d20c722818bd33d787b70eb13cf72ce5904b1"}}
	, "fields-wit-aliases": {
		stem: "aliases"
		, control: "f27c08ee9d9a46cb25c18340b5726381291776f1324b13e2b75707684fe8695f"
		, receipt: "94456599599073da220305c40cde255952cb59cb98b64a9f7e627ce8cd8968e1"
		, hosted: {run: 49035935201,job: 150830672391,attempt: 1,upload: 16642974004,bytes: 119639581,digest: "sha256:d748a136727bb864c3d66fc399207e7b1ef72eb3c810dfdb8605d4f67ff6dd4d",log: "a8af3bfa81936fb1fa5c7abae4218d45b23f269f5037b5f2f867954117669746"}}
	, "fixed-fin-wit": {
		stem: "fixed-fin"
		, control: "eb23cfd76163ee51cd672c62345fb871755cd94351ff5d721b43a02db8af4571"
		, receipt: "f3c42388087f53a65ae9381b450d96384b965d155bd8140c4cf0f4ca84c1f136"
		, hosted: {run: 49032590342,job: 150819863921,attempt: 1,upload: 16641333900,bytes: 118653934,digest: "sha256:e696283b85c3110447ade2c1ea03d75c6fdc6219a9090a1234fae62dae077bb1",log: "a26ceffc341d64475dcc6d14ea849f6576571d0dce2a62913a34da0b8ab16524"}}
	, "specialized-wit": {
		stem: "specialized"
		, control: "394c1bd6cb45dc0a835a9ede453dc382e97d1c178e1665ce88325a3c9e5ca747"
		, receipt: "f765dd87d3ee579d816cb534664422ca178c9b052f8d393bfe0b9d1abb9f469d"
		, hosted: {run: 49032078697,job: 150818193626,attempt: 1,upload: 16641835706,bytes: 118751737,digest: "sha256:b66caca1c0727e15b3e47f72a2a56ee7d29a9b9f1554dca98df776ad7028934f",log: "fd2a329f5266b652d77933843dcc79c8ed3cc5fce20edfd9767cf9d0173c303e"}}
};
/**
 * Read the installed WIT application positions for one lane.
 *
 * @param key - Selected WIT application lane.
 * @param read - Read a retained input by name.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedWitSitePositions(key,read,occupied)
{
	const {stem,receipt,control,hosted}=installedWitSitePins[key],old=await checkWitSiteInstallerControl(key,await read("wit-"+stem+"-install-control.json"),control);
	const raw=await read("wit-sites-"+stem+".json");assert.equal(sha256(raw),receipt);const r=JSON.parse(raw);assert.deepEqual(r.hosted,hosted);
	const packages=rows=>rows.map(row=>withoutEvidenceFields(row,"trials"));assert.deepEqual(packages(r.rows),packages(old.rows));
	return repairedWitSitePositions(key,r,repairedWitSiteLane(key,hosted.run,hosted.job),occupied);
}
/**
 * Load the original WIT site control.
 *
 * @param key - Selected WIT application lane.
 */
export async function witSiteControl(key)
{
	assert.ok(Object.hasOwn(refs,key));const [stem,pin]=refs[key],raw=await readFile(new URL("../../docs/evidence/successor-c601940/wit-"+stem+"-hosted.json",import.meta.url));
	assert.equal(sha256(raw),pin);const r=JSON.parse(raw),{lane,suite}=witValueUploads["--"+key];verifiedWitSpecialPositions(r,lane,suite);return r;
}
/**
 * Verify the pinned WIT installer receipt for this lane.
 *
 * @param key - Selected WIT application lane.
 * @param raw - Raw bytes of the installed release receipt.
 * @param pin - Required digest of the original evidence.
 */
export async function checkWitSiteInstallerControl(key,raw,pin)
{
	assert.equal(sha256(raw),pin);const old=await witSiteControl(key),r=JSON.parse(raw);
	const {image,scope,installs,key: saved,...copy}=r;assert.deepEqual([image,scope,saved],[recursiveConsumerImage,"historical-wit-site-installer-control",key]);
	assert.deepEqual({...copy,scope: old.scope},old);checkWitSiteConsumers(key,old.rows,installs);return old;
}
/**
 * Validate the repaired WIT application and return distinct positions.
 *
 * @param key - Selected WIT application lane.
 * @param r - Recorded evidence for the selected release.
 * @param lane - Expected consumer lane and workflow identity.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function repairedWitSitePositions(key,r,lane,occupied)
{
	const old=await witSiteControl(key),{suite}=witValueUploads["--"+key],{product,harness,verifier,rows,captures,hosted}=r;
	assert.deepEqual([r.scope,r.image,r.key,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],["repaired-wit-site-installs",recursiveConsumerImage,key,lane.artifactProduct,old.harness,lane.verifier,lane.run,lane.job,1]);
	assert.ok([hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(hosted.bytes<=lane.maxMiB*2**20);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);assert.match(hosted.log,/^[0-9a-f]{64}$/u);
	checkRecursiveWitBuilds(captures,rows.map(r=>({...r,path: r.route})));
	assert.equal(r.comparison,sha256(canonicalJson({product,harness,verifier,rows,captures})));
	for(const [i,row] of rows.entries())for(const name of ["route","tree","binding","contract"])assert.deepEqual(row[name],old.rows[i][name]);
	checkWitSiteConsumers(key,rows,r.installs);const ids=suite.positions(rows);assert.deepEqual(ids,r.positions);assert.deepEqual(ids,old.positions);
	for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
