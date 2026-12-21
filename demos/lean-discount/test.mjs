/** @file Exercise the specialized browser package on the same orders as installed clients. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as api from "./runtime.mjs";
import { verifyVectors } from "./verify-vectors.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

test("common checkout and return vectors", () => {
	assert.equal(verifyVectors(api), 9);
});

test("the installed results identify this checkout, proof, and all consumers", () => {
	const read = file => readFileSync(new URL(file, import.meta.url));
	const hash = file => createHash("sha256").update(read(file)).digest("hex");
	const record = JSON.parse(read("installed.json"));
	for(const [file, digest] of Object.entries(record.source)) assert.equal(hash(file), digest);
	assert.deepEqual(record.proof, JSON.parse(read("runtime/proof-audit.json")));
	for(const [file, info] of Object.entries(record.proof.sourceFiles)) assert.equal(hash(file), info.sha256);
	assert.equal(record.builds[0].receiptSha256, JSON.parse(read("runtime/package-info.json")).receipt);
	const packages = record.builds.flatMap(b => b.packages.map(p => p.name));
	assert.deepEqual(packages.sort(), [
		"@lean-bridge/runtime", "@lean-gallery/discount"
		, "lean-gallery-discount", "lean-gallery/discount"
	]);
	assert.equal(hash("vectors.json"), record.vectors);
	assert.equal(hash("checkout.py"), record.backend.source);
	assert.deepEqual(record.backend.posted, ["924", "0", "0", "925"]);
	for(const [name, file] of Object.entries({ npm: "verify-vectors.mjs", PHP: "consumer.php", Python: "consumer.py" }))
	{
		assert.equal(hash(file), record.consumers[name].test);
		assert.equal(record.consumers[name].count, JSON.parse(read("vectors.json")).length);
	}
});

test("independent cumulative and remaining-balance rounding agree", () => {
	const benchmark = createBenchmark();
	benchmark.sample(0);
	benchmark.sample(1);
});

test("a return cannot roll back the count or pay out more than the original line", () => {
	const order = {
		currency: "USD", discount: 3n
		, items: [{ id: 1, price: 101n, quantity: 7n, eligible: true }]
	};
	const receipt = api.allocateDiscount(order).ok;
	const handle = api.prepare(order, receipt).ok;
	let previous = 0n, paid = 0n;
	try
	{
		for(const target of [0n, 1n, 1n, 4n, 2n, 5n, 3n, 7n, 7n, 4n])
		{
			const { ok } = api.refundPrepared(handle, { id: 1, previous, target });
			assert(ok.returned >= previous);
			paid += ok.amount;
			assert.equal(paid, ok.cumulative);
			assert(paid <= receipt.lines[0].paid);
			previous = ok.returned;
		}
		assert.equal(paid, 704n);
	} finally
	{
		handle.dispose();
	}
	assert.throws(() => api.refundPrepared(handle, { id: 1, previous, target: 7n }));
});
