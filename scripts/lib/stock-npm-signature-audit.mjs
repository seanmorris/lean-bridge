/** @file Reconstruct the guarded signature receipts against all original profile and archive identities offline. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkRecordClientTrace} from "./repaired-npm-record-clients.mjs";
import {repairedSignatureInventory,signatureBaseline} from "./repaired-npm-signature-deliveries.mjs";
import {signatureReceiptInputs} from "./repaired-npm-signature-inputs.mjs";
import {npmSignatureSuites} from "./successor-npm-signature-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v));
const reports={
	"direct-dependent": "e46a1ded7b3f2e289e20ce85fb63812a963ce283a695371ef1166608fd344409"
	, "fin-callbacks": "a749129857d04d48db529c2deaba2882832fae3976401f10f8d8e3ffa4622a03"
	, "host-null": "7931c16155aea63f086c65f1a888f19d1b9c11d428f981cb80a5845b5f44f089"
	, "optional-parameter": "8d0188273701d696b2e46cbeba9f277e484ab719abf78292d789b1fd22dec49f"
	, "specializations": "87340e0309561d147f97aa4ba90f58e254a662527bd34bb51940f2f7c6a767fc"
	, "structural-subtype": "6b9143f25037d223c68712ba8e00092b2df20ede533c0a96cc650e75b461fab9"
};
const routes=["ordinary-source","reviewed-ir"];
const factKeys=["positions","receipt","component","runtime","binding","sourceTree","ir","declarations","wasm","core","runtimeIdentity"];
const read=name=>readFile(new URL("../../docs/evidence/"+name+".json",import.meta.url));

/**
 * Compare each named call, including the browser profiles stored by digest in the parent.
 *
 * @param product - Control or repair.
 * @param suite - The selected producer suite.
 * @param parent - Digest of the original producer bundle.
 * @param source - The suite in that bundle.
 * @param record - Verified first-attempt replay.
 * @param complete - Reopened full client reports when the parent stores browser digests.
 */
function checkProduct(product,suite,parent,source,record,complete)
{
	const rows=source.rows??source.routes;
	assert.deepEqual(Object.keys(record.traces).sort(),routes);
	assert.deepEqual(rows.map(r=>r.route??r.path),routes);
	if(source.rows)assert.deepEqual(Object.keys(complete).sort(),routes);
	const expected=rows.map((row,i)=>{
		const route=routes[i],clients=row.named??complete[route];
		if(!row.named)
		{
			assert.deepEqual([clients.source,clients.nodeSource],[row.source,row.nodeSource]);
			assert.deepEqual([clients.profiles["node-javascript"],clients.profiles["node-typescript"]],[row.node,row.typed]);
			for(const [profile,original] of Object.entries(row.browsers))assert.equal(hash(clients.profiles[profile]),original.digest);
		}
		checkRecordClientTrace(clients,record.traces[route]);
		assert.equal(record.traces[route].local,hash(clients));
		const facts=Object.fromEntries(factKeys.map(k=>[k,row[k]]));
		return {route,facts,hosted: hash(clients)};
	});
	assert.deepEqual(record,{
		scope: "stock-npm-signature-process-audit",product,suite,parent
		, inputs: signatureReceiptInputs(suite,source),kit: workshopPackageProduct
		, upload: source.hosted.upload,comparison: source.comparison
		, rows: expected,traces: record.traces
	});
}

/**
 * Validate both products' actual caller results before checking the six job and upload pins.
 *
 * @param receipt - Collected first-attempt reports and the three missing profile sets.
 */
export async function checkStockSignatureAudit(receipt)
{
	const {reports: jobs,supplement}=receipt;
	assert.deepEqual(Object.keys(receipt).sort(),["reports","supplement"]);
	assert.deepEqual(Object.keys(jobs).sort(),Object.keys(reports).sort());
	assert.deepEqual(Object.keys(supplement).sort(),["direct-dependent","fin-callbacks","specializations"]);
	const previous=await read("successor-c601940/npm-signatures-hosted"),current=await read("package-repair-f3376a0/npm-signatures");
	assert.equal(sha256(previous),signatureBaseline);
	assert.equal(sha256(current),"2be5f79d97c2efcb92d701a4f0b1c57fa443e5f20c3ce8f8efa00b36b122f4f5");
	const old=JSON.parse(previous),repair=JSON.parse(current);
	repairedSignatureInventory(previous,repair);
	for(const suite of npmSignatureSuites)
	{
		const {records}=jobs[suite];
		checkProduct("control",suite,signatureBaseline,old.suites[suite],records.control,supplement[suite]);
		checkProduct("repair",suite,sha256(current),repair.suites[suite],records.repair,supplement[suite]);
		assert.deepEqual(records.control.traces,records.repair.traces);
	}
	const structural=await read("package-repair-f3376a0/structural-npm"),record=jobs["structural-subtype"].records;
	assert.equal(sha256(structural),"ab880daa338f834b2c48883b9f4fc1ad24ed6869e453768dbac0d8a2342bcdd9");
	assert.equal(record.structural,sha256(structural));
	const authors=JSON.parse(structural).rows;
	assert.deepEqual(authors.map(r=>r.route),["ordinary","reviewed"]);
	assert.deepEqual(Object.keys(record.traces).sort(),authors.map(r=>r.route));
	for(const {route,clients} of authors)checkRecordClientTrace(clients,record.traces[route]);
	for(const [suite,digest] of Object.entries(reports))assert.equal(hash(jobs[suite]),digest,suite);
}
