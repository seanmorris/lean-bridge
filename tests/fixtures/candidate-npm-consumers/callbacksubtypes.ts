import * as api from "callbacksubtypes";

let argument: bigint | undefined;
const reply = api.callHost(api.withRecovery((value: bigint): bigint => {
	argument = value;
	return value + 1n;
}, 1n));
const closure = api.makeClosure(9n);
const refuses = (fn: () => unknown) => {
	try { fn(); } catch (error) { if (/failed \(5\)/u.test(String(error))) return true; throw error; }
	throw new Error("Expected the Subtype check to reject zero");
};
const badReply = refuses(() => api.callHost(api.withRecovery(() => 0n, 1n)));
const badArgument = refuses(() => closure(0n));
const recovered = closure(3n);
closure.dispose();
console.log(JSON.stringify({argument: String(argument),reply: String(reply),badArgument,badReply,recovered: String(recovered)}));
