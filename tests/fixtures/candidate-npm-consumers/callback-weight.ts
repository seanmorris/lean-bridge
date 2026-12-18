import * as api from "callbackcheckedrecords";

const item = (weight: bigint, limit: bigint): api.Weighted => ({weight,limit});
const closure = api.makeNestedClosure(0n);
const rejects = (value: api.Weighted) => {
	try { closure(value); }
	catch (error) { if (/failed \(5\)/u.test(String(error))) return true; throw error; }
	throw new Error("Expected the installed package to reject this weight");
};
const valid = closure(item(2n,5n));
const zeroWeight = rejects(item(0n,5n));
const aboveLimit = rejects(item(6n,5n));
const recovered = closure(item(5n,5n));
const disposed = closure.dispose();
console.log(JSON.stringify({valid: String(valid),zeroWeight,aboveLimit,recovered: String(recovered),disposed}));
