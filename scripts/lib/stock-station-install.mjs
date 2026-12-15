/** @file Stock installs of Station's unchanged identity, validation, exception and lifetime callers. */
import assert from "node:assert/strict";
import {copyFile,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {brickMathRepository} from "../../tests/helpers/brick-math.mjs";
import {runStockComposer} from "./repaired-composer-install.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
import {runOfflineLinuxConsumer,cpanConsumerModules} from "./repaired-perl-tariff-container.mjs";
import {stationLanes} from "./candidate-station-fields.mjs";
export const stockStationImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Bind both execution placements to the original PHP API, inner receipt and all four loaded providers.
 *
 * @param stock - Results of the independently installed application.
 * @param opened - Verified package contents.
 * @param client - Downstream application under test.
 */
export function checkStockStationPhp(stock,opened,client)
{
	assert.equal(stock.image,composerSignatureImage);
	const f=opened.facts;assert.equal(stock.php,"8.3.6");for(const h of [stock.phpSha256,stock.composerSha256])assert.match(h,/^[a-f0-9]{64}$/u);
	assert.deepEqual(stock.direct,{"lean-bridge/workshop": "1.0.0"});assert.deepEqual(stock.resolved,{"brick/math": "1.0.0","lean-bridge/workshop": "1.0.0"});
	const libraries=Object.fromEntries(Object.entries(f.libs).map(([p,id])=>[p.split("/").at(-1),id.sha256]));assert.equal(Object.keys(libraries).length,4);
	const expected={stdout: stationLanes.php.output+"\n",caller: sha256(client),libraries,api: f.api,receipt: f.manifest};assert.deepEqual(stock.observations,{installed: expected,relocated: expected});
}
/**
 * Require every Ruby identity/lifetime call in both physical locations, using the exact shipped library bytes.
 *
 * @param stock - Results of the independently installed application.
 * @param opened - Verified package contents.
 * @param client - Downstream application under test.
 */
export function checkStockStationRuby(stock,opened,client)
{
	assert.equal(stock.image,stockStationImage);
	const f=opened.facts;assert.match(stock.version,/^ruby 3\.3\.12 /u);for(const h of [stock.ruby,stock.gem])assert.match(h,/^[a-f0-9]{64}$/u);
	assert.deepEqual([stock.archive,stock.gemSpec],[f.archive.sha256,f.gemSpec]);assert.equal(Object.keys(f.libs).length,4);
	const expected={stdout: stationLanes.ruby.output+"\n",libraries: f.libs,api: f.api,receipt: f.manifest,caller: sha256(client)};
	assert.deepEqual(stock.observations,{installed: expected,relocated: expected});
}
/**
 * Composer resolves Brick Math automatically; the offline guest has no producer checkout or compiler.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param opened - Verified package contents.
 * @param client - Downstream application under test.
 */
export async function installStockStationPhp(handoff,opened,client)
{
	assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);const dir=await mkdtemp(join(tmpdir(),"lb-stock-station-php-"));
	try
	{
		const f=opened.facts,archive=join(handoff,f.archive.path);assert.equal(sha256(await readFile(archive)),f.archive.sha256);await copyFile(archive,join(dir,"component.zip"));
		const brick=(await brickMathRepository(dir)).package;delete brick.dist;await copyFile(join(dir,"brick-math-1.0.0.zip"),join(dir,"brick.zip"));await writeFile(join(dir,"client.php"),client,{flag: "wx"});
		const input={name: "lean-bridge/workshop",version: "1.0.0",archive: f.archive.sha256,inner: f.manifest,application: "station",caller: sha256(client),libraries: Object.fromEntries(Object.entries(f.libs).map(([p,id])=>[p.split("/").at(-1),id.sha256])),brick,brickSha256: sha256(await readFile(join(dir,"brick.zip")))};
		await writeFile(join(dir,"input.json"),canonicalJson(input),{flag: "wx"});const stock={image: composerSignatureImage,...await runStockComposer(dir,["component.zip","brick.zip","client.php"],composerSignatureImage)};checkStockStationPhp(stock,opened,client);return stock;
	}finally
	{await rm(dir,{recursive: true});}
}
/**
 * Transfer a dedicated stock Ruby and exact gem, never the author project, to a no-network consumer.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param opened - Verified package contents.
 * @param client - Downstream application under test.
 */
export async function installStockStationRuby(handoff,opened,client)
{
	const dir=await mkdtemp(join(tmpdir(),"lb-stock-station-ruby-")),repo=fileURLToPath(new URL("../../",import.meta.url)),worker=join(repo,"scripts/stock-station-ruby-host.mjs");
	try
	{
		const f=opened.facts,archive=join(handoff,f.archive.path);assert.equal(sha256(await readFile(archive)),f.archive.sha256);await copyFile(archive,join(dir,"component.gem"));await writeFile(join(dir,"consumer.rb"),client,{flag: "wx"});
		const input={archive: f.archive.sha256,gemSpec: f.gemSpec,caller: sha256(client),files: opened.files,libraries: f.libs};await writeFile(join(dir,"input.json"),canonicalJson(input),{flag: "wx"});
		const ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),gem=await realpath(process.env.LEAN_BRIDGE_GEM);const prefixes=[...new Set([ruby,gem].map(p=>{const d=dirname(p);assert.ok(d.endsWith("/bin"));const root=dirname(d);assert.ok(root.split("/").filter(Boolean).length>2);return root;}))];
		const yaml="/usr/lib/x86_64-linux-gnu/libyaml-0.so.2";assert.equal(sha256(await readFile(yaml)),"8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7");
		const files=[...cpanConsumerModules(repo,[worker]),...prefixes,join(dir,"component.gem"),join(dir,"consumer.rb"),join(dir,"input.json"),yaml,await realpath(yaml)];
		const stock={image: stockStationImage,...runOfflineLinuxConsumer(worker,[dir,ruby,gem],files,stockStationImage,512)};checkStockStationRuby(stock,opened,client);return stock;
	}finally
	{await rm(dir,{recursive: true});}
}
