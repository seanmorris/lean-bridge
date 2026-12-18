/** @file Stock Composer Dials installs transfer only ZIPs, caller files and a fixed consumer worker. */
import assert from "node:assert/strict";
import {copyFile,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {brickMathRepository} from "../../tests/helpers/brick-math.mjs";
import {readPhpDialsZip} from "./candidate-php-dials-archive.mjs";
import {phpDialsBoundary} from "./candidate-php-immediate-install.mjs";
import {runStockComposer} from "./repaired-composer-install.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
/**
 * Independently reopen every namespace and library before sending archives to an offline consumer.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param receipt - Authenticated package receipt.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function openStockPhpDials(handoff,receipt,ir,ev)
{
	const facts=await readPhpDialsZip(handoff,receipt,ir,ev),[archive]=facts.package.artifacts;
	const files=readClosedPackageZip(await readFile(join(handoff,archive.path))),inner=JSON.parse(files.get("lean-bridge/package-receipt.json"));
	return {...facts,libraries: inner.libraries};
}
/**
 * Require original close/shutdown/fork checks and independent boundaries in both physical locations.
 *
 * @param stock - Results of the independently installed application.
 * @param opened - Verified package contents.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkStockPhpDials(stock,opened,inputs)
{
	assert.equal(stock.php,"8.3.6");for(const h of [stock.phpSha256,stock.composerSha256])assert.match(h,/^[a-f0-9]{64}$/u);
	assert.deepEqual(stock.direct,{"example/dials": "1.0.0"});assert.deepEqual(stock.resolved,{"brick/math": "1.0.0","example/dials": "1.0.0"});
	const expected=Object.fromEntries(["iterate","shutdown","boundary"].map(mode=>[mode,{source: sha256(mode==="boundary"?inputs.boundary:inputs.client),stdout: mode==="boundary"?JSON.stringify(phpDialsBoundary)+"\n":"",state: "closed",libraries: opened.libraries,api: opened.publicApi,receipt: opened.inner}]));
	assert.deepEqual(stock.observations,{installed: expected,relocated: expected});
	assert.deepEqual(stock,{direct: stock.direct,resolved: stock.resolved,php: stock.php,phpSha256: stock.phpSha256,composerSha256: stock.composerSha256,observations: stock.observations});
}
/**
 * Invoke only stock Composer by public package name; no author checkout, compiler or network enters the guest.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param opened - Verified package contents.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function installStockPhpDials(handoff,opened,inputs)
{
	assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);
	const dir=await mkdtemp(join(tmpdir(),"lb-stock-php-dials-"));
	try
	{
		const [archive]=opened.package.artifacts,original=join(handoff,archive.path);assert.equal(sha256(await readFile(original)),archive.sha256);
		await copyFile(original,join(dir,"component.zip"));const brick=(await brickMathRepository(dir)).package;delete brick.dist;
		await copyFile(join(dir,"brick-math-1.0.0.zip"),join(dir,"brick.zip"));
		await writeFile(join(dir,"original.php"),inputs.client,{flag: "wx"});await writeFile(join(dir,"boundary.php"),inputs.boundary,{flag: "wx"});
		const input={name: opened.package.name,version: opened.package.version,archive: archive.sha256,inner: opened.inner,application: "dials",libraries: opened.libraries,sources: {original: sha256(inputs.client),boundary: sha256(inputs.boundary)},brick,brickSha256: sha256(await readFile(join(dir,"brick.zip")))};
		await writeFile(join(dir,"input.json"),canonicalJson(input),{flag: "wx"});
		const stock=await runStockComposer(dir,["component.zip","brick.zip","original.php","boundary.php"],composerSignatureImage);checkStockPhpDials(stock,opened,inputs);return stock;
	}finally
	{await rm(dir,{recursive: true});}
}
