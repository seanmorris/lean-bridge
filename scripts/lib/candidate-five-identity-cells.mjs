/** @file Admit only the identity positions exercised by the original five-host npm packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkTariffBrowser,checkTariffReport,tariffPlacements} from "./candidate-tariff.mjs";
import {checkTicketBrowser,checkTicketReport,ticketPlacements,ticketSuites} from "./candidate-ticket.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {applicationPlacements,checkApplicationBrowser,checkApplicationReport} from "./candidate-application-callback.mjs";
const hash=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const checkBrowsers=(row,check)=>{
	assert.equal(sha256(canonicalJson(row.engines)),row.browsers);assert.deepEqual(Object.keys(row.engines).sort(),["chromium","firefox","webkit"]);
	for(const {version,observations} of Object.values(row.engines))
	{assert.match(version,/^\d+(?:\.\d+)+$/u);check(observations);}
};
const tariffRow=(row,sources)=>{
	assert.deepEqual(row.contract,{record: "lean:Owned.Tariff",field: "quote",function: "bridge:Callbackc76efe1884eeff08ff2b",chooser: "bridge:Callback2ca40b1cd788f0bbf538",placements: tariffPlacements});
	hash(row.report);checkBrowsers(row,checkTariffBrowser);const run=row.replay;hash(run.emitted);assert.equal(run.relocated,true);
	checkTariffReport({sourceHashes: sources,node: run.node,typescript: run.typed,browser: row.engines.chromium.observations},sources);
};
const ticketRow=(row,sources)=>{
	assert.deepEqual(row.contract,{ticket: "lean:Owned.Ticket",construct: "bridge:Callback60ed36c479633deb92ea",factory: "bridge:Callbacka7d8ed1bfbfe73e8f63d",incoming: "bridge:Callback8888ca73758942c958fd",placements: ticketPlacements});
	assert.deepEqual(Object.keys(row.consumers).sort(),[...ticketSuites].sort());
	for(const client of ticketSuites)
	{
		const x=row.consumers[client],run=x.replay;hash(x.report);checkBrowsers(x,obs=>checkTicketBrowser(client,obs));hash(run.emitted);assert.equal(run.relocated,true);
		checkTicketReport(client,{sourceHashes: sources[client],node: run.node,typescript: run.typed,browser: x.engines.chromium.observations},sources[client]);
	}
};
const applicationRow=(row,sources)=>{
	assert.equal(sha256(canonicalJson(row.contract)),"753972064f70f261681acdb4f30972fd182e3ef8287986300ea0eca4eb1559d4");
	hash(row.report);checkBrowsers(row,checkApplicationBrowser);const run=row.replay;hash(run.emitted);assert.equal(run.relocated,true);
	checkApplicationReport({sourceHashes: sources,node: run.node,typescript: run.typed,browser: row.engines.chromium.observations},sources);
};
const suites=new Map([
	["npm-tariff",["npmTariff",tariffPlacements,tariffRow,"ea34ca7c9e508b309d2b2b6a1319dcd1ab64508d859ac0e2d15467a19c9fbd16"]]
	, ["npm-ticket",["npmTicket",ticketPlacements,ticketRow,"757c38b8c2874078b0a4e7b89d037335166e6bdfe425756a56f4f00a532ab46d"]]
	, ["npm-application-callbacks",["npmApplicationCallbacks",applicationPlacements,applicationRow,"082cdf5bd8f6c45f0622ef22a96010645720f6d6d64dbde23c992c816f511709"]]
]);
/**
 * Verify the immutable job, archive and both source routes before publishing any position.
 *
 * @param exact - Previously accepted positions.
 * @param ledger - Candidate and compact receipt pins.
 * @param read - Original receipt reader.
 * @param name - Immutable suite name.
 */
export function addFiveIdentityCells(exact,ledger,read,name)
{
	assert.ok(suites.has(name));const [property]=suites.get(name),pin=ledger[property];
	if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw),h=r.hosted,v=fiveProducers[name];
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier],[corpusCandidate,corpusCandidate,1,"installed-"+name,v.verifier]);
	assert.deepEqual([h.run,h.job,h.attempt,h.conclusion,h.upload,h.digest],[v.run,v.job,1,"success",pin.upload,pin.digest]);
	assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && Number.isSafeInteger(h.bytes) && h.bytes>0 && h.bytes<=64*1024**2);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	const keys=fiveIdentityPositions(r,name);assert.ok(keys.every(k=>!exact.has(k)));
	for(const key of keys)exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}
/**
 * Derive positions only from both verified releases and the authentic public programs on five hosts.
 *
 * @param r - Receipt whose originating job has been independently authenticated.
 * @param name - Selected suite, not a list of positions from the report.
 */
export function fiveIdentityPositions(r,name)
{
	assert.ok(suites.has(name));const [,positions,checkRow,sources]=suites.get(name),ticket=name==="npm-ticket",h=r.hosted;
	hash(r.log);hash(r.comparison);hash(r.toolchain.compiler);assert.match(r.toolchain.node,/^v22\.\d+\.\d+$/u);
	for(const v of [r.toolchain.typescript,r.toolchain.playwright]) assert.match(v,/^\d+\.\d+\.\d+$/u);
	assert.equal(sha256(canonicalJson(r.sources)),sources);
	if(ticket) assert.equal(sha256(canonicalJson(r.inputs)),"f5f791414d8c7edafa2e8e2239bd494cfd217af70b42ddeb85ffd235347f5922");
	assert.deepEqual(r.rows.map(row=>row.route),["ordinary","reviewed"]);const keys=[];
	for(const [i,row] of r.rows.entries())
	{
		for(const k of ["sourceTree","receipt","binding","component","runtime","runtimeIdentity","core","main","identity","declarations"]) hash(row[k]);
		if(i) hash(row.reviewed);else assert.equal(row.reviewed,null);
		checkRow(row,r.sources);
		for(const host of npmContractProfiles) for(const place of positions)
		{const [shape,pos]=place.split("/");keys.push([host,shape,i?"reviewed-ir":"ordinary-source",pos].join("/"));}
	}
	const [a,b]=r.rows;for(const k of ["sourceTree","receipt","component"]) assert.notEqual(a[k],b[k]);
	for(const k of ["runtime","runtimeIdentity","main"]) assert.equal(a[k],b[k]);
	if(ticket)
	{
		const pair=r.pair;
		assert.deepEqual([pair.ordinaryReceiptSha256,pair.reviewedReceiptSha256,pair.runtimeArchive.sha256,pair.leanSourceSha256],[a.receipt,b.receipt,a.runtime,r.inputs["tests/fixtures/onboarding/owned-dotnet-callables/Owned.lean"]]);
		assert.equal(pair.runtimeArchive.path,"lean-bridge-runtime-0.0.0-abi2."+a.runtimeIdentity+".tgz");
		assert.ok(Number.isSafeInteger(pair.runtimeArchive.bytes) && pair.runtimeArchive.bytes>0 && pair.runtimeArchive.bytes<=h.bytes);
	}
	assert.equal(new Set(keys).size,positions.length*2*npmContractProfiles.length);return keys.sort();
}
