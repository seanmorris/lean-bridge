import * as api from "callbackcheckedrecords";

let argument = "";
const zero: api.Interval = {lo: 0n,hi: 0n};
const invalid: api.Interval = {lo: 5n,hi: 2n};
const reply = api.callHost(api.withRecovery((value: api.Interval): api.Interval => {
	argument = [value.lo,value.hi].join(",");
	return {lo: value.lo,hi: value.hi+2n};
}, zero));
const refuses = (fn: () => unknown) => {
	try { fn(); } catch (error) { if (/failed \(5\)/u.test(String(error))) return true; throw error; }
	throw new Error("Expected the checked record to reject the reversed interval");
};
const badReply = refuses(() => api.callHost(api.withRecovery(() => invalid,zero)));
const closure = api.makeClosure(9n);
const badArgument = refuses(() => closure(invalid));
const recovered = closure({lo: 2n,hi: 6n});
closure.dispose();
console.log(JSON.stringify({argument,reply: String(reply),badArgument,badReply,recovered: String(recovered)}));
