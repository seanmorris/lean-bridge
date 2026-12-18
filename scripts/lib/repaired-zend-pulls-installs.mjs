/** @file Reconstruct both actual installed-app reports before crediting the two PHP-Wasm iterator signatures. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pullsInstallVerdict} from "./candidate-pulls-install-verdict.mjs";
import {checkPullsDeployments,earlierZendPulls} from "./repaired-zend-pulls-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
const sources={
	"scripts/check-candidate-zend-pulls-install.mjs": "6c50822d33a655273772c2396658232a337834fbb5b8f71b5e528270f85856ec"
	, "scripts/lib/candidate-pulls-install.mjs": "46a613646f7e4647331bea9756d1b1985b3ad629e3e63d3c57463f0a233c6712"
	, "scripts/lib/candidate-zend-worker-deploy.mjs": "6806ae14f02d5b539d98d4b29fbc6c5214da2c5ad19298916e08cae2c1900354"
	, "tests/helpers/php-wasm-io-installed-browser.mjs": "086e1a8ca18a9c1a8f6a834df80687198773294d8856a1a420903fe47ce89a5a"
	, "tests/helpers/brick-math.mjs": "49a4fa58b1140141bb82bf77e767e45b5e996d706827c2936be081413e05a0c2"
};
/**
 * Compare installed iterator behavior and return distinct positions.
 *
 * @param old - Original package record for the same author routes.
 * @param r - Installation evidence for the selected release.
 * @param existing - Positions already credited to other installations.
 */
export function qualifyRepairedPulls(old,r,existing)
{
	assert.deepEqual([r.product,r.verifier,r.provenance],[
		workshopPackageProduct,"de5eaa295c133d9cf1963fc5cfc88f00b035240c"
		, {run: 49082976781,job: 150981953296,attempt: 1,upload: 16663585581,bytes: 7529078,digest: "sha256:8d297ead2834c23b9fe29c529606eab5ce31a8ef6308b10b58a124e2d9164240",log: "f702da465ac3586a18a2c76abf3a82ff356759c3ba87e59a86a1b52df6b6d509"}]);
	const {reports,pins,trace,clients}=r,verdict=pullsInstallVerdict(reports,pins);
	checkPullsDeployments(old,pins,{reports,clients,trace,verdict});
	for(const [tools,digest,expected] of [[r.hostedTools,r.hostedReceipt,"2c77d614fd2b4ad056d5508d7b6e5674a3309876a89df321cae02c1354b510cf"]
		, [r.localTools,r.replayReceipt,"d7b3567b4dba02ae48f53b29fece1f29fabcde1329f7aa1facdc12bc31c73670"]]){
		assert.equal(digest,expected);assert.equal(digest,hash({schemaVersion: 1,revision: r.product,pins: hash(pins),clients,tools,sources,trace,reports,verdict}));
		}
	assert.deepEqual(r.signatures,old.signatures);for(const id of r.signatures)assert.ok(!existing.has(id),"already credited: "+id);return r.signatures;
}
/**
 * Read the repaired PHP-Wasm iterator installation receipt.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedRepairedPulls(bytes,existing)
{
	const raw=await bytes("php-wasm-iterator-installs.json");assert.equal(sha256(raw),"023523eaa4be7508ff501b7a87dd0f8cdb9d401d43ce02b321ead285910fdbf8");
	return qualifyRepairedPulls(await earlierZendPulls(),JSON.parse(raw),existing);
}
