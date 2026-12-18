/** @file Only a terminal, first-attempt, independent reinstall of both routes may publish the compact receipt. */
import assert from "node:assert/strict";
export const envelopeReinstall={run: 48420526250,job: 148720225081};
export const envelopeReinstallVerification={...envelopeReinstall
	, artifact: 16340584691,bytes: 14437
	, zip: "sha256:d3ceadd95ed55c798e97fbcfd6ba610e7d2c66c1d493ce7f397aa7de530aaf59"
	, log: "35e4bccc7013d1459316ecd770bf8217ba4ae411fc3e18c2648051f34761a29a"};
export const envelopeReinstallReceipt="0336b071e07cdc7a1ab58e4bbdbe64609f47ba89035f64e5f9a2aca840946f7d";
export const envelopeReinstallSpec={
	verifier: "2650f313ca363be38761115166c6cde84d6bd900"
	, tag: "ci/vo1224-perl-envelope-replay/"
	, workflow: "candidate-perl-envelope-replay.yml"
	, title: "Reopen both CPAN Envelope builds and reinstall the field caller on four Perl ABIs"
	, steps: ["Verify immutable inputs without installing Lean","Verify or build four version and threading combinations","Reopen component and runtime archives and reinstall both ways","Retain the verified CPAN receipt"]
	, groups: ["receipt"],uploads: {receipt: ["perl-envelope-verified-",4]}
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const prefix="Verified independent CPAN Envelope field receipt ",final=events.filter(e=>e.startsWith(prefix));
		assert.equal(final.length,1);const comparison=final[0].slice(prefix.length);assert.match(comparison,/^[a-f0-9]{64}$/u);
		const ordered=["ordinary-source","reviewed-ir"].map(route=>route+": authenticated both CPAN Envelope builds and reran all eight installed field callers");
		ordered.push(final[0]);assert.deepEqual(events.filter(e=>ordered.includes(e)),ordered);return {series: {},comparison};
	}
};
