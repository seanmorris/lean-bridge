/** @file Execute the one-argument API after compiling against the installed package. */
import { keep } from "direct-proof-erasure";

const arity: Parameters<typeof keep>["length"] = 1;
if(keep.length !== arity) throw new Error("A proof parameter reached the public API");

/** Checked by the compiler only. JavaScript accepts extra arguments at runtime. */
function typeErrors(): void
{
	// @ts-expect-error The generated signature has no proof argument.
	keep(42, true);
	// @ts-expect-error A proof-shaped value is not a UInt32.
	keep({proof: true});
}
void typeErrors;

const boundary = [0, 1, 0x7fffffff, 0xffffffff];
const observe = (n: number): number => {
	const out: number = keep(n);
	if(out !== n) throw new Error("Wrong result for " + n);
	return out;
};
const values = boundary.map(observe);
let rejected = 0;
for(const invalid of [-1, 0x100000000, 1.5, NaN])
{
	try
	{ keep(invalid); }
	catch(error)
	{
		if(!(error instanceof TypeError)) throw error;
		rejected++;
		continue;
	}
	throw new Error("Invalid input accepted: " + invalid);
}
console.log(JSON.stringify({arity, values, rejected, recovered: observe(42)}));
