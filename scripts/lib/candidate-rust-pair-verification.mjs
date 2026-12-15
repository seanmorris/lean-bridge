/** @file Independently observed hosted producer facts; the receipt cannot nominate its own evidence. */
import assert from "node:assert/strict";
const routes={ordinary: "e434967ab0f6c7252dc2adc81a04a2303530021dc57b48099b2fd9a6651c8eab",reviewed: "bf346b03415fbecedb64d9946322f97f470a10349660c277839df225786ff036"};
export const rustPairAuthority={
	builds: {first: {...routes},second: {...routes}}
	, comparison: "af95abba5c9e0730fe0d0753c86a69762f87fe320a032d5adf8803e068909708"
	, log: "f49c76bc3145c72c242e9547a6c90e715b2c70adc39d60a884180d0fae5297f0"
	, upload: {id: 16337723533,bytes: 103098969,digest: "sha256:bd6774d758c6f804f112e53c9aba0fad1df4aaa828036e95b54b054763636059"}};
export const rustPairVerificationJob={run: 48415432625,job: 148702108157};
export const rustPairVerification={...rustPairVerificationJob,artifact: 16338489092,bytes: 4754,zip: "sha256:9c114d7b8ae53980b54015510db37030c8603e90d330ee7b3cbfa3a2ea0e3045",log: "9b76a2ca878c210c0109d2ccfade8f41256b7699d05e68f9f236d05d3548cbbb"};
export const rustPairReceiptHash="0e2bf2e672f0a38b0db8ca6036d978197271899e182a9bb9bc6c3858d8b56209";
export const rustPairReplaySpec={
	verifier: "69ee02366dc63d9722e97d2d7c93524b9f3bc405"
	, tag: "ci/vo1224-rust-pair-replay/"
	, workflow: "candidate-rust-pair-replay.yml"
	, title: "Independently reinstall original Rust Gauge packages and rerun both Cargo callers"
	, steps: [
		"Install the verifier dependencies"
		, "Prepare the pinned consumer compiler and third-party Cargo registry"
		, "Reopen both original Gauge builds and reinstall both downstream applications"
		, "Retain only the checked receipt"]
	, groups: ["receipt"],uploads: {receipt: ["rust-pair-verified-",4]}
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const end="Verified independent Rust Pair receipt ",complete=events.filter(e=>e.startsWith(end));assert.equal(complete.length,1);
		const comparison=complete[0].slice(end.length);assert.match(comparison,/^[a-f0-9]{64}$/u);
		const expected=["ordinary","reviewed"].map(route=>route+": authenticated both Rust Gauge builds and reinstalled both Cargo caller orders cold and relocated");
		expected.push(complete[0]);assert.deepEqual(events.filter(e=>expected.includes(e)),expected);
		return {series: {},comparison};
	}
};
