/** @file Run the typed direct Subtype boundary, including refusal and recovery, against the installed package. */
import {scalar} from "structuralsubtypes";

const wide = 1n << 100n;
const valid: bigint = scalar(wide);
let rejected = false;
try { scalar(0n); }
catch (error) {
	if (!(error instanceof Error) || !/failed \(5\)/u.test(error.message)) throw error;
	rejected = true;
}
const recovered: bigint = scalar(1n);
// This type guard is compile-time only. The generated declaration must require bigint.
if (false) {
	// @ts-expect-error A JavaScript number is not the public Nat carrier.
	scalar(2);
}
if (valid !== wide || !rejected || recovered !== 1n) throw new Error("Incorrect positive Subtype argument");
console.log(JSON.stringify({valid: String(valid), rejected, recovered: String(recovered)}));
