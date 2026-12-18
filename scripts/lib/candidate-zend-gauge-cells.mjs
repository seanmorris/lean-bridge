/** @file Credit only the two installed PHP-Wasm Gauge.Pair field positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {gaugeProfile,gaugeReview} from "./candidate-zend-gauge-archive.mjs";
import {gaugeLane} from "./candidate-zend-gauge-origin.mjs";

const evidence="zend-gauge",digest="a2bc192d109b3bedba82008f2cc5544c4f7487b29ac6350799b1f30be7833196";
const pkg="example/php-workshop",peerPkg="example/php-sidekick",runtime="@lean-bridge/runtime";
const toolsHash=v=>sha256(canonicalJson(v));
const pin={sha256: digest,voComment: 6389};
const clients={
	"consumer.php": "1085784c639a67c7663892fc42e86d50e488169f86b2b2eaf12be68f94f5364f"
	, "installed.mjs": "cd27dc70edf6ccf5914efe5e286e6cee1875f9ed47b154bd03256d5f1076cd6d"
	, "node.mjs": "1fa0d137d5dd52ce9ddc9f2ed82f49d2ec2dec6652a3536803b3d5352951d1ca"
};

/**
 * Read the authenticated comparison of both builds; do not count the peer or the host engines.
 *
 * @param r - Recorded package and application evidence for PHP-Wasm Gauge fields.
 */
export function zendGaugeKeys(r)
{
	const {rows,applications}=r.independent;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.profile,r.review],
		[1,"hosted-standalone-zend-gauge-fields",corpusCandidate,gaugeLane.verifier,gaugeProfile,gaugeReview]);
	assert.deepEqual([r.origin.run,r.origin.job,r.origin.attempt,r.origin.upload,r.origin.bytes,r.origin.digest],
		[gaugeLane.run,gaugeLane.job,1,16362096304,10760945,"sha256:a4c88905c4185288852b4cb2c7fd6e090c9d854ec1cde00c5d4729b23abe2986"]);
	assert.equal(r.comparison,"6c7e510d54b1e332ca4daf07588a400f701ea0eddda88e03f181d7432bbb83d5");
	assert.deepEqual(Object.keys(rows).sort(),["ordinary","peer","reviewed"]);
	assert.deepEqual(Object.keys(applications).sort(),["ordinary","reviewed"]);
	assert.equal(new Set(Object.values(rows).map(p=>p.tree)).size,3);
	assert.equal(new Set(Object.values(rows).map(p=>p.archives.component)).size,3);
	assert.equal(rows.peer.site,null);
	for(const author of ["ordinary","reviewed"])
	{
		const p=rows[author],peer=rows.peer,{install,report,runs}=applications[author];
		assert.deepEqual(p.site,{record: "lean:Gauge.Pair",host: "host:meter.Box",fields: ["lead","spare"],flip: "lean:Gauge.flip"});
		assert.equal(p.review,author==="ordinary"?null:gaugeReview);
		assert.deepEqual(applications[author].clients,clients);
		assert.deepEqual(install.composer.direct,{[pkg]: "1.0.0",[peerPkg]: "1.0.0"});
		assert.deepEqual(Object.keys(install.composer.packages).sort(),["brick/math",peerPkg,pkg]);
		assert.deepEqual(install.npm.direct,{["@"+pkg]: "1.0.0",["@"+peerPkg]: "1.0.0"});
		const packs=install.npm.packages;
		assert.deepEqual(Object.keys(packs).sort(),["@"+peerPkg,"@"+pkg,runtime]);
		for(const [name,row] of [[pkg,p],[peerPkg,peer]])
		{
			assert.equal(packs["@"+name].archive,row.archives.component);
			assert.deepEqual(packs["@"+name].dependencies,{[runtime]: "0.0.0-abi2."+row.runtime});
			assert.equal(packs[runtime].archive,row.archives.runtime);
		}
		assert.equal(packs[runtime].version,"0.0.0-abi2."+p.runtime);
		assert.deepEqual(runs,["embedded","composer"].flatMap(mode=>["Node","Chromium"].map(host=>({
			code: 0
			, host
			, mode
			, stderr: ""
			, stdout: "Gauge: alias, invalid field, recovery, swapped identities, sibling values and peer mutation passed"
		}))));
		assert.equal(report,toolsHash({
			candidate: corpusCandidate,profile: gaugeProfile,author
			, receipts: {primary: p.receipt,peer: peer.receipt}
			, archives: {primary: p.archives,peer: peer.archives}
			, install,clients,runs
		}));
	}
	return ["php-wasm/host-object/ordinary-source/field","php-wasm/host-object/reviewed-ir/field"];
}

/**
 * Register the original, independently replayed receipt without overwriting prior evidence.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendGaugeCells(exact,ledger,read)
{
	if(!ledger.zendGaugeFields)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.zendGaugeFields,pin);
	const raw=read(evidence),r=JSON.parse(raw);
	assert.equal(sha256(raw),digest);assert.equal(raw.toString(),canonicalJson(r));
	const keys=zendGaugeKeys(r);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: pin.voComment});
	return keys.length;
}
