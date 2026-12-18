/** @file Count only individually replayed PHP positions, preserving prior two-library evidence. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sha256 } from "../../src/capsule/node.mjs";
import { directIdentityPositions } from "./candidate-callable-identity.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { payloadFields } from "./candidate-structured-payload-fields.mjs";
import { phpOrigin } from "./candidate-php-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const inputs={
	"php-compounds": ["compound","ac05b91728838114119374b6b328978c34dcd7aac345154907afc51446f82c11","f58a062845259eea7c0fd53634a8ab5fd1c5d400653fa70e3824d20b1e6a01a4"]
	, "php-callables": ["callable","824a8fb875ac3e878e55d41d958e14c301b77f3307fc5e01ee1dc097766bc613","4d699d320bd3129a7cc52582562ce34707acc01bdf48251daac7d5793119de39"]
	, "php-structured-callables": ["structured-callable","6313fe13b83310deb274a772c9d408219ed1be338142649bc7973162fc8ed4a5","7831ed9ca811764d147b96b36daa3e6309c3b5e82dbbad995efab91c6eb91e0a"]
};
const routes=["ordinary-source","reviewed-ir"],digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);

/**
 * A missing or partial suite cannot earn another suite's positions. Repeated modes,
 * build passes and direct positions already established by the oracle earn no extra cells.
 *
 * @param exact - Earlier qualified positions.
 * @param ledger - Candidate and per-upload receipt pins.
 * @param read - Small receipt reader.
 */
export function addPhpCorpusCells(exact,ledger,read)
{
	const pins=ledger.phpCorpus??{},pending=new Map(),uploads=new Set(),expected=expectedCallableScopes(true);
	assert.ok(Object.keys(pins).every(k=>Object.hasOwn(inputs,k)));
	for(const [suite,[type,test,srcHash]] of Object.entries(inputs))
	{
		const pin=pins[suite]; if(!pin) continue;
		const key="native-"+suite,raw=read(key),r=JSON.parse(raw),h=r.hosted,fixture=suite.slice(4),structured=fixture==="structured-callables",primitive=fixture==="callables";
		assert.equal(sha256(raw),pin.sha256); assert.equal(ledger.candidate,corpusCandidate);
		assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.candidate,r.run,r.job,r.verifier],[1,"installed-native-php-corpus",suite,corpusCandidate,phpOrigin.run,phpOrigin.job,phpOrigin.verifier]);
		assert.deepEqual([r.test,r.source,h.upload,h.digest,h.attempt],[test,srcHash,pin.upload,pin.digest,1]); digest(r.log); digest(r.comparison);
		assert.ok(["success","failure"].includes(h.conclusion)); assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(h.bytes>0 && h.bytes<=180*1024**2 && Number.isSafeInteger(h.bytes)); assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && !uploads.has(h.upload));uploads.add(h.upload);
		assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
		assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
		for(const o of Object.values(r.originals))
		{
			digest(o.tap); digest(o.report);
		}
		const scope=expected[fixture];assert.deepEqual(r.positions.scope.map(s=>[s.shape,s.positions]),scope);
		const claims=[...scope];
		if(primitive)
		{
			assert.deepEqual(r.positions.identity,directIdentityPositions);
			for(const [shape,p] of Object.entries(directIdentityPositions)) claims.push([shape,[p.position]]);
		}
		if(structured)
		{
			assert.deepEqual(r.positions.fields,{record: "lean:Structured.Payload",export: "lean:Structured.callRecord",fields: payloadFields});
			for(const {shape} of payloadFields) claims.push([shape,["field"]]);
		}
		assert.deepEqual(r.rows.map(v=>v.path),routes); assert.equal(new Set(r.rows.map(v=>v.archive.sha256)).size,2);
		const src=readFileSync(new URL("../../tests/fixtures/"+type+"-consumers/php.php",import.meta.url),"utf8"); assert.equal(sha256(src),srcHash);
		for(const row of r.rows)
		{
			const {path,facts: f}=row;
			for(const v of [row.archive.sha256,row.receipt,row.model,row.bindingIr,row.runtime,row.sourceTree,f.inner,f.request,f.host,f.tool]) digest(v);
			for(const mode of ["weak","strict"])
			{
				const program=src.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict" ? 1 : 0)+");")
					.replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir" ? "value" : "arg")+"';");
				assert.equal(f.sources[mode],sha256(program)); assert.ok(f.counts[mode]>(fixture==="compounds" ? 30000 : 50000));
			}
			if(!primitive) digest(f.faults);
			for(const [shape,ps] of claims) for(const p of ps)
			{
				const id=["php-native",shape,path,p].join("/"),prior=exact.get(id)??pending.get(id);
				if(!prior) pending.set(id,{evidence: key,voComment: pin.voComment});
				else if(prior.evidence==="component-oracle-shop-"+path) assert.equal(prior.alsoEvidence,"component-oracle-telemetry-"+path);
				else assert.ok(structured && prior.evidence==="native-php-compounds" && ["option","tuple","result"].includes(shape) && ["parameter","result"].includes(p),"Unexpected overlap: "+id);
			}
		}
	}
	for(const [id,claim] of pending) exact.set(id,claim);
	return pending.size;
}
