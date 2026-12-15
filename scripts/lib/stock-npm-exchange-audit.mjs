/** @file Reconstruct the exact exchange, iterator and peer client reports from the separate product receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const exchangeAuditVerifier="674d011bfc85b723f7fa5b67485907c0243746da";
export const exchangeSuites=Object.freeze(["ticket","tariff","application-callbacks","Gauge","Pulls","cursor","workshop-io"]);
/**
 * Pin the two threaded replacements separately from the five original successful jobs.
 *
 * @param suite - One of the seven client families.
 */
export const exchangeAuditOrigin=suite=>["cursor","workshop-io"].includes(suite)
	?{verifier: "2f85b23ba57537c5a6685c9cf716f877a8fef03e",runId: 49467357819,tag: "threaded"}
	:{verifier: exchangeAuditVerifier,runId: 49465691700,tag: "exchanges"};
const pins={
	"npm-exchanges": "d55d737d4f77e129d5fa58469d08897ba315f64bf474dacb905fd851f9c51a60"
	, "npm-exchange-install-controls": "754f2b2750a5c9bf17e4ec8374277b27205f03d01206a130d2d79b14ae6f143d"
	, "npm-ticket-field": "7ba11f77d12898f20bb057cc92eb5f5d562d93e2e0a62ddb2bbb831f81c61fbc"
	, "npm-ticket-field-install-controls": "d1bea2a2703337feb180100290c36237b8220e4051d0f4dcba8c2fa54a04cc38"
	, "npm-sync-gaps": "1afe72d73175838321fd77f0b4fa125ba53d92c240d5ba30554a818fe5cbf95a"
	, "npm-sync-gap-install-controls": "3b827739f4e3c48eea6d158a293e5c8ecc2261ed36d11c82a6e86403e7d37e99"
	, "npm-pulls": "543128345c0b0c0403c6807c317e57648d7577b4c6b792eeb25ac2b43ce3d854"
	, "npm-gauge": "f7a46558f18454901791212858dfc3564c35be4c6353a49d34cc6977aaefcc8c"
	, "async-cursor": "25c2afaa491bf4990a3c3f7cfb8773a2fbd54be512c3fe3874b7c43f01e6e291"
	, "async-cursor-install-controls": "b0ab0a93c00e50bad6c784bdc86c61d8c66748fc450020a6b835cbb4148a2fb3"
	, "workshop-immediate-io": "ab94929a6e8f0bdf38bb768c6af81c13287320413cd2cc56d1e04bc331bc97d6"
};
const read=async name=>{
	const family=["npm-pulls","npm-gauge"].includes(name)?"candidate-226b7fe8":"package-repair-f3376a0";
	const bytes=await readFile(new URL("../../docs/evidence/"+family+"/"+name+".json",import.meta.url));
	assert.equal(sha256(bytes),pins[name]);return JSON.parse(bytes);
};

/**
 * Rebuild all expected file digests, including the extra Ticket field and historical browser files.
 *
 * @param suite - One hosted client family.
 */
export async function expectedExchangeReports(suite)
{
	const expected={};
	if(suite==="cursor")
	{
		expected.control=await read("async-cursor-install-controls");
		expected.repair=await read("async-cursor");
	}
	else if(suite==="workshop-io")expected.repair=await read("workshop-immediate-io");
	else if(["Gauge","Pulls"].includes(suite))
	{
		const {local}=await read("npm-"+suite.toLowerCase());
		const historical=(await read("npm-sync-gap-install-controls")).suites[suite];
		const common={...local,verifier: exchangeAuditVerifier,scope: "historical-named-sync-gap-control"};
		expected.control={...common,rows: historical.node};
		expected["browser-control"]={...common,rows: historical.browser};
		expected.repair=(await read("npm-sync-gaps")).suites[suite];
	}
	else
	{
		assert.ok(["ticket","tariff","application-callbacks"].includes(suite));
		expected.control=(await read("npm-exchange-install-controls")).suites[suite];
		expected.repair=(await read("npm-exchanges")).suites[suite];
		if(suite==="ticket")
		{
			expected["field-control"]=await read("npm-ticket-field-install-controls");
			expected["field-repair"]=await read("npm-ticket-field");
		}
	}
	return Object.fromEntries(Object.entries(expected).map(([key,value])=>[key+".json",sha256(canonicalJson(value))]));
}

/**
 * Require the original five successful jobs and the two successful threaded replacement jobs.
 *
 * @param reports - Independently authenticated upload reports, one per client family.
 */
export async function checkExchangeAudit(reports)
{
	assert.deepEqual(Object.keys(reports).sort(),exchangeSuites.toSorted());
	const jobs=new Set(),uploads=new Set();
	for(const suite of exchangeSuites)
	{
		const {runId,verifier}=exchangeAuditOrigin(suite),{hosted}=reports[suite];
		assert.deepEqual([hosted.run,hosted.verifier],[runId,verifier]);
		for(const id of [hosted.job,hosted.upload,hosted.bytes])assert.ok(Number.isSafeInteger(id)&&id>0);
		assert.match(hosted.log,/^[a-f0-9]{64}$/u);
		assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);
		jobs.add(hosted.job);uploads.add(hosted.upload);
		assert.deepEqual(reports[suite],{suite,hosted,records: await expectedExchangeReports(suite)});
	}
	assert.equal(jobs.size,exchangeSuites.length);assert.equal(uploads.size,exchangeSuites.length);
}
