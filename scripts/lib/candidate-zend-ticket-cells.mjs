/** @file Credit only direct PHP-Wasm resource callback positions that were independently replayed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {ticketLane,ticketUpload} from "./candidate-zend-ticket-origin.mjs";
import {checkTicketReport,ticketTrees} from "./candidate-zend-ticket-reports.mjs";
const routes=["ordinary","reviewed"],hex=/^[0-9a-f]{64}$/u,evidence="zend-ticket";
const component="@example/tariff-quotes",runtime="@lean-bridge/php-wasm-copied-runtime",api="example/tariff-quotes";
const hash=q=>sha256(canonicalJson(q));
/**
 * Cross-check the original per-install reports, aggregate, package relationships and replay provenance.
 *
 * @param replay - Receipt of independently regenerated packages and rerun consumers.
 * @param reports - Original canonical installed report for each route.
 */
export function zendTicketKeys(replay,reports)
{
	const r=replay,{log,...origin}=r.origin;assert.match(log,hex);
	assert.deepEqual(origin,{run: ticketLane.run,job: ticketLane.job,attempt: 1,upload: ticketUpload.id,bytes: ticketUpload.size_in_bytes,digest: ticketUpload.digest});
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.builds,r.regeneratedArchives,r.independentExecutions]
		,[1,"hosted-php-wasm-ticket-replay",corpusCandidate,ticketLane.verifier,4,12,64]);
	assert.deepEqual([r.tools.candidate,r.tools.verifier],[r.candidate,r.verifier]);
	assert.deepEqual([r.caller,r.driver],["58b44ddb7b5cf7d60633c02df2f78cfc3a044c54374a3d8e2c8f392cd7f81522","7402be450f7d819d81b45f7587cdfda3f8a10cd172770da95ebd393919092ca4"]);
	assert.deepEqual(Object.keys(r.routes).sort(),routes);assert.deepEqual(Object.keys(reports).sort(),routes);
	const summary={scope: "direct-php-wasm-ticket",candidate: r.candidate,caller: r.caller,driver: r.driver,builds: 4,executions: 64,routes: {}};
	for(const route of routes)
	{
		const p=r.routes[route],q=reports[route];
		assert.deepEqual([p.route,p.candidate,p.tree,p.source,p.review],[
			route
			, corpusCandidate
			, ticketTrees[route]
			, "fdb8e52e99f89ccd512c93d60c3d37f1aefe75c66454e55cb6ceb345db655d92"
			, route==="reviewed"?"76a1c0991918e86e8b4d81760a71306c10ace3d322b0af22c6b4290d0e7c2241":null
		]);
		assert.deepEqual(Object.keys(p.archives).sort(),["api","component","runtime"]);
		for(const h of [p.receipt,p.model,p.binding,p.wasm,p.runtime,p.loader,p.installed,...Object.values(p.archives)])assert.match(h,hex);
		const pkgs=q.npm.packages,npmIntegrity={component: pkgs[component].integrity,runtime: pkgs[runtime].integrity},apiSha1=q.composer.packages[api].shasum;
		assert.match(apiSha1,/^[0-9a-f]{40}$/u);for(const integrity of Object.values(npmIntegrity))assert.match(integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);
		assert.equal(pkgs[runtime].version,"0.0.0-copied1."+p.loader);
		checkTicketReport(q,{route,caller: r.caller,driver: r.driver,receipt: p.receipt,archives: p.archives,npmIntegrity,apiSha1});
		assert.equal(hash(q),p.installed);
		summary.routes[route]={tree: p.tree,receipt: p.receipt,archives: p.archives,npm: q.npm,composer: q.composer,report: p.installed};
	}
	const {ordinary,reviewed}=r.routes;
	for(const k of ["tree","receipt","model","binding","wasm","installed"])assert.notEqual(ordinary[k],reviewed[k],k);
	for(const k of ["source","loader","runtime"])assert.equal(ordinary[k],reviewed[k],k);
	for(const k of ["api","component"])assert.notEqual(ordinary.archives[k],reviewed.archives[k],k);
	assert.equal(ordinary.archives.runtime,reviewed.archives.runtime);assert.equal(hash(summary),r.summary);
	return ["ordinary-source","reviewed-ir"].flatMap(route=>["callback-parameter","callback-result"].map(site=>"php-wasm/resource/"+route+"/"+site));
}

const pin={sha256: "07d5d44f6ea7d81d8ed9903abaf6f48b0c23ef95d873098787db83128c698c00",voComment: 6395};
/**
 * Require the pinned canonical receipt and both matching independent installation witnesses.
 *
 * @param exact - Map of positions already credited for this candidate.
 * @param ledger - Exact-archive evidence ledger.
 * @param read - Reader of retained evidence bytes by ID.
 */
export function addZendTicketCells(exact,ledger,read)
{
	if(!ledger.zendDirectTicket)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.zendDirectTicket,pin);
	const verified=(id,h)=>{
		const bytes=read(id),obj=JSON.parse(bytes);
		assert.equal(sha256(bytes),h,id);assert.equal(bytes.toString(),canonicalJson(obj));return obj;
	};
	const replay=verified(evidence,pin.sha256);
	const reports=Object.fromEntries(routes.map(route=>[route,verified(evidence+"-install-"+route,replay.routes[route].installed)]));
	const keys=zendTicketKeys(replay,reports);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: pin.voComment});
	return keys.length;
}
