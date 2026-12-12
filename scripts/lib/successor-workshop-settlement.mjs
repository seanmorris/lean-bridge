/** @file Exercise cancellation, late replies and recovery using a prepared Workshop npm package. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {deliverySources} from "./candidate-workshop-delivery-receipt.mjs";
import {replayFiveConsumers} from "./candidate-five-replay.mjs";
import {runNamedExchangeBrowsers} from "./successor-npm-exchange-browser.mjs";
import {installSuccessorNpmSetByName} from "./successor-npm-name-install.mjs";
import {independentExchangeReact,checkExchangeNpmClient} from "./successor-npm-exchange-clients.mjs";

const pkg="@lean-bridge/workshop-host-example",directory=fileURLToPath(new URL("../../tests/fixtures/candidate-workshop-delivery/",import.meta.url));
const files=Object.fromEntries(Object.keys(deliverySources).map(name=>[name==="node.mjs"?"object-node.mjs":name==="react.mjs"?"object-react.mjs":name,name]));
const sourceHashes=Object.fromEntries(Object.entries(files).map(([name,path])=>[name,deliverySources[path]]));
const expected={turnWhilePending: true,reason: "operation-cancelled",cancelledSettlements: 1,lateInspections: 0,recovered: 42,completedCancel: false};
export const plainSettlementEntry="183511d2d88767609375391582351932824ea52f0ae2ae1ff6567b13d791f14e";
/** Verify the exact original downstream programs without building or loading the released component. */
export async function checkSettlementSources()
{
	for(const [p,h] of Object.entries(deliverySources))assert.equal(sha256(await readFile(join(directory,p))),h,p);
	assert.equal(sha256(await readFile(new URL("../fixtures/npm-delivery-plain.mjs",import.meta.url))),plainSettlementEntry);
}
/**
 * Verify that the public, emitted binding being called is actually the asynchronous Workshop operation.
 *
 * @param handoff - Verified package-set directory.
 * @param facts - Original compiler facts from the corresponding parent release.
 */
export async function workshopTaskInterface(handoff,facts)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,facts.receipt);const components=receipt.packages.filter(p=>p.role==="component");assert.equal(components.length,1);
	const [component]=components;assert.equal(component.name,pkg);assert.equal(component.artifacts.length,1);
	const [a]=component.artifacts,bytes=await readFile(join(handoff,a.path));assert.equal(sha256(bytes),facts.component);
	const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 16<<20,maxBytes: 32<<20});
	const ir=files.get("metadata/binding-ir.json");assert.equal(sha256(ir),facts.publicIr);assert.equal(sha256(files.get("index.d.ts")),facts.declarations);
	const decls=JSON.parse(ir).declarations.filter(d=>d.name==="map_box");assert.equal(decls.length,1);const [d]=decls;
	assert.deepEqual([d.source.declaration,d.resultMode],["Workshop.mapBox","promise"]);assert.ok(d.effects.includes("async")&&d.effects.includes("host-call"));
	return {name: d.name,source: d.source.declaration,resultMode: d.resultMode,publicIr: facts.publicIr,declarations: facts.declarations};
}
/**
 * Check the actual outcomes in an installed browser deployment; an unmounted component must
 * cancel its pending operation without delivering state updates. A plain page has no React tree.
 *
 * @param kind - Plain or mounted React deployment.
 * @param v - Results observed through the application's public API.
 */
export function checkSettlementBrowser(kind,v)
{
	assert.ok(["plain","react"].includes(kind));
	const result={page: expected,worker: expected};
	if(kind==="react")Object.assign(result,{react: expected,unmount: {requested: true,updates: 0,reason: "operation-cancelled"}});
	assert.deepEqual(v,result);
}
/**
 * Recheck a hosted result against separately installed Node, TypeScript and locked React dependencies.
 *
 * @param named - Recorded installed-host observations.
 * @param facts - Independently inspected original package and Wasm member digests.
 * @param node - Separate source-free Node and emitted TypeScript executions.
 * @param react - Independently resolved framework and released component.
 */
export function checkWorkshopSettlement(named,facts,node,react)
{
	assert.deepEqual([node.node,node.typed,node.relocated],[expected,expected,true]);assert.match(node.emitted,/^[a-f0-9]{64}$/u);assert.notEqual(node.emitted,deliverySources["typed.mts"]);
	const {browsers}=named,engines=browsers.react.first;
	for(const [kind,b] of Object.entries(browsers))for(const v of Object.values(b.first))
	{assert.match(v.version,/^\d+(?:\.\d+)+$/u);checkSettlementBrowser(kind,v.observations);}
	checkExchangeNpmClient(named,{facts,node,react,pkg,report: {sourceHashes,installedBytes: [facts.core,facts.main].sort()},engines,plainEntry: plainSettlementEntry,reactEntry: "object-react.mjs"});
}
/**
 * Run or independently replay one prepared package without a Lean tool, source tree or direct runtime dependency.
 *
 * @param options - Pinned product checkout, verified handoff, original package facts, local tools and optional hosted results.
 * @param options.cwd - Immutable consumer fixture and tool checkout.
 * @param options.handoff - Closed, verified Workshop npm package set.
 * @param options.facts - Facts independently derived from those package bytes.
 * @param options.tools - Pinned downstream TypeScript compiler identity.
 * @param options.lock - Original package lock for React and its dependencies.
 * @param [options.hosted] - When independently replaying, authenticate these hosted browser observations.
 */
export async function runWorkshopSettlement({cwd,handoff,facts,tools,lock,hosted})
{
	const report={receiptSha256: facts.receipt,node: expected,typescript: expected,sourceHashes,installedBytes: [facts.core,facts.main].sort()};
	const node=await replayFiveConsumers(handoff,report,cwd,tools,files,true,path=>join(directory,path),installSuccessorNpmSetByName);
	const browsers=hosted?hosted.browsers:await runNamedExchangeBrowsers({cwd,handoff,files,pkg,report,workshop: true,delivery: {directory,check: checkSettlementBrowser}});
	const named={node,browsers,receipt: facts.receipt};
	const react=await independentExchangeReact(cwd,handoff,pkg,lock);checkWorkshopSettlement(hosted??named,facts,node,react);
	return {named,react};
}
