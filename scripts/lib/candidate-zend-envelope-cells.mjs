/** @file Verify the retained public calls and credit one recursive field per PHP-Wasm author route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {envelopePins,envelopeSite} from "./candidate-recursive-envelope.mjs";
import {envelopeLane} from "./candidate-zend-envelope-origin.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";

const evidence="zend-envelope",routes=["ordinary-source","reviewed-ir"];
const hash=value=>sha256(canonicalJson(value)),digest=/^[0-9a-f]{64}$/u;
const app="@lean-bridge-test/recursive-php-wasm",api=app.slice(1),runtime="@lean-bridge/php-wasm-copied-runtime";
const upload={
	run: 48467619020
	, job: 148883545524
	, attempt: 1
	, upload: 16365313988
	, bytes: 8522280
	, digest: "sha256:6cd34d07b6be2671a5038e45faad4f17c7c721321637a500002ae75c624099bb"};

/**
 * Validate the installed evidence for PHP-Wasm Envelope fields.
 *
 * @param r - Recorded package and application evidence for PHP-Wasm Envelope fields.
 * @param originals - Original package records for each author route.
 */
export function zendEnvelopeKeys(r,originals)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.builds,r.regeneratedArchives,r.independentExecutions],
		[1,"hosted-php-wasm-recursive-field-replay",corpusCandidate,envelopeLane.verifier,4,12,64]);
	const {log,...origin}=r.origin;assert.match(log,digest);assert.deepEqual(origin,upload);
	assert.deepEqual([r.tools.candidate,r.tools.verifier],[r.candidate,r.verifier]);
	assert.deepEqual(Object.keys(r.routes).sort(),routes);assert.deepEqual(Object.keys(originals).sort(),routes);
	const summary={candidate: r.candidate,scope: "recursive-field",sites: envelopeSite,caller: r.caller,driver: r.driver,builds: 4,executions: 64,routes: {}};
	const configs=[];
	for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])
		configs.push({strict,mode,loading,host,observed: "Envelope.tree: empty, depth 12, wrong field type rejected, recovery passed"});
	for(const route of routes)
	{
		const p=r.routes[route],q=originals[route];
		assert.deepEqual([p.candidate,p.route,p.review,p.sites],[corpusCandidate,route,route==="ordinary-source"?null:envelopePins.review,envelopeSite]);
		assert.deepEqual([q.scope,q.caller,q.driver,q.runs],["php-wasm-recursive-field-named-install",r.caller,r.driver,configs]);
		for(const k of ["tree","source","receipt","model","binding","wasm","runtime","loader","installed"])assert.match(p[k],digest,k);
		for(const k of ["candidate","route","sites","source","tree","review","receipt","archives"])assert.deepEqual(p[k],q[k],k);
		assert.deepEqual(Object.keys(p.archives).sort(),["api","component","runtime"]);
		assert.deepEqual(q.composer.direct,{[api]: "1.0.0"});assert.deepEqual(q.npm.direct,{[app]: "1.0.0"});
		assert.deepEqual(Object.keys(q.composer.packages).sort(),["brick/math",api]);
		const pkgs=q.npm.packages;assert.deepEqual(Object.keys(pkgs).sort(),[app,runtime,"php-wasm"].sort());
		assert.deepEqual([pkgs[app].archive,pkgs[runtime].archive,pkgs[runtime].version,pkgs[app].dependencies],
			[p.archives.component,p.archives.runtime,"0.0.0-copied1."+p.loader,{[runtime]: pkgs[runtime].version}]);
		assert.deepEqual([pkgs["php-wasm"].version,pkgs["php-wasm"].integrity],["0.1.0",copiedEngineIntegrity]);
		assert.equal(hash(q),p.installed);
		const {receipt,tree,source,review,archives,npm,composer}=q;
		summary.routes[route]={receipt,tree,source,review,archives,npm,composer,executionCount: 32,perBuildReport: p.installed};
	}
	const [o,v]=routes.map(route=>r.routes[route]);
	for(const k of ["receipt","tree","model","binding","wasm","installed"])assert.notEqual(o[k],v[k],k);
	for(const k of ["source","loader","runtime"])assert.equal(o[k],v[k],k);
	assert.equal(o.archives.runtime,v.archives.runtime);assert.notEqual(o.archives.component,v.archives.component);assert.notEqual(o.archives.api,v.archives.api);
	assert.equal(hash(summary),r.summary);
	return routes.map(route=>["php-wasm","recursive",route,"field"].join("/"));
}

const receiptPin={sha256: "62ce1979830ae5c22a96d00dc68c90ce1537e5175dcfc1bfb0abe8f34f029e4d",voComment: 6392};
/**
 * Register verified positions for PHP-Wasm Envelope fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendEnvelopeCells(exact,ledger,read)
{
	if(!ledger.zendRecursiveEnvelope)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.zendRecursiveEnvelope,receiptPin);
	const json=(id,h)=>{
		const bytes=read(id),obj=JSON.parse(bytes);
		assert.equal(sha256(bytes),h,id);assert.equal(bytes.toString(),canonicalJson(obj));return obj;
	};
	const replay=json(evidence,receiptPin.sha256);
	const installed=Object.fromEntries(routes.map(route=>[route,json(evidence+"-install-"+route,replay.routes[route].installed)]));
	const keys=zendEnvelopeKeys(replay,installed);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: receiptPin.voComment});
	return keys.length;
}
