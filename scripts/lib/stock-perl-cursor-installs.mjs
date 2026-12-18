/** @file Requalify complete synchronous Perl iterator stock-install chains and actual public programs, never compiler-only signatures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlCursorContracts} from "./stock-perl-cursor.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkCursorInstall} from "./candidate-perl-cursor-replay.mjs";
import {checkStockPerlCheckedInventory} from "./stock-perl-checked-installs.mjs";
import {stockPerlCheckedInterpreters} from "./stock-perl-checked-program.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {checkPerlCursorProviders} from "./stock-perl-cursor-providers.mjs";
import {perlOwnerAppImage,cpanResolverToolPins} from "./repaired-perl-owned-installs.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stockPerlCursorObserver="a1db20f73520bba194e8b876c5b368fc298d59b057f4cfb7ba0d58b9d1380f3a";
/** Authenticate both unchanged original public programs and the read-only preload by actual source bytes. */
export function stockPerlCursorCallers()
{
	const c=perlCursorContracts(),entries=[["consumer.pl","native-immediate-cursor/consumer.pl","tests/fixtures/native-immediate-cursor/consumer.pl"],["observations.pl","candidate-perl-immediate/observations.pl","verifier:observations.pl"],["ObserveCursor.pm","candidate-perl-immediate/ObserveCursor.pm",null]];return Object.fromEntries(entries.map(([name,path,key])=>{
		const raw=readFileSync(new URL("../../tests/fixtures/"+path,import.meta.url)),sha=sha256(raw);assert.equal(sha,key?c.sourceFiles[key]:stockPerlCursorObserver);return [name,sha];
	}));
}
/**
 * Check four actual ABIs, both XS modes, original finalization/boundary checks, every provider and both physical placements.
 *
 * @param r - Complete actual independent stock installation receipt.
 * @param opened - Independently reopened actual exact package pair and closed inventories.
 * @param product - Immutable original or repaired SDK identity.
 * @param route - Original ordinary or independently reviewed author.
 */
export function checkStockPerlCursorReceipt(r,opened,product,route)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));const c=perlCursorContracts(),pin=c.metadata[route],fact=c.facts[route],callers=stockPerlCursorCallers();assert.ok(pin&&fact);assert.equal(hash(opened),pin.opened);assert.deepEqual({...r,executions: undefined,template: undefined},{schemaVersion: 1,product,route,scope: "independent-cpan-synchronous-iterator-installations",image: perlOwnerAppImage,opened: pin.opened,receipt: pin.receipt,callers,executions: undefined,template: undefined});assert.equal(sha256(r.template),opened.roles.component.manifest.files["lib/LeanBridge/Dials.pm"]);const components={Runtime: {sha: fact.packs.Runtime.archive,manifest: opened.roles.runtime.manifest},Dials: {sha: fact.packs.Dials.archive,manifest: opened.roles.component.manifest,loader: Buffer.from(r.template)}},runtime=opened.roles.runtime.manifest,packages=Object.entries(opened.roles).map(([role,v])=>({target: "cpan",ecosystem: "cpan",profile: "native-perl-io-v1",role,name: v.manifest.distribution,version: v.manifest.version,runtimeIdentity: v.manifest.nativeRuntimeIdentity,runtimeDelivery: role==="runtime"?"provided":"dependency",requires: role==="runtime"?[]:[{ecosystem: "cpan",name: runtime.distribution,version: runtime.version}],artifacts: [fact.packs[role==="runtime"?"Runtime":"Dials"].artifact]}));assert.deepEqual(r.executions.map(e=>e.abi),perlProofConfigs);for(const [i,e]of r.executions.entries())
	{
		const abi=perlProofConfigs[i];assert.deepEqual([e.route,e.receipt,e.tools,e.callers],[route,pin.receipt,cpanResolverToolPins,callers]);assert.deepEqual(e.runs.map(v=>v.row.mode),perlProofModes);for(const [j,run]of e.runs.entries())
		{
			const {row,resolution,traces,files}=run,mode=perlProofModes[j];assert.deepEqual([row.interpreter.configuration,row.interpreter.executableSha256,row.observer,row.resolution],[abi,stockPerlCheckedInterpreters[i],stockPerlCursorObserver,hash(resolution)]);checkCpanResolution(resolution,packages,"LeanBridge::Dials",cpanResolverToolPins);checkCursorInstall(row,traces,files,{configuration: abi,mode,executable: stockPerlCheckedInterpreters[i],components});assert.deepEqual(row.coldProviders,row.relocatedProviders);assert.equal(row.coldProviders.length,4);for(const provider of row.coldProviders)
			{
				const command=provider.executable.path;assert.ok(command.endsWith("/"+abi+"/bin/perl"));checkPerlCursorProviders(provider,{files,command,interpreter: row.interpreter});
			}checkStockPerlCheckedInventory(files,{"component-trace": traces.Dials.trace,"runtime-trace": traces.Runtime.trace},opened);for(const v of Object.values(files))
			{assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>=0);assert.match(v.sha256,/^[a-f0-9]{64}$/u);if(v.bytes===0)assert.equal(v.sha256,sha256(Buffer.alloc(0)));}
		}
	}return r;
}
