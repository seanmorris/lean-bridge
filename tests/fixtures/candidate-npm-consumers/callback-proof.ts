import * as api from "callbackcheckedrecords";

// If the proof is exposed as even an optional public property, this stops compiling.
type Fields = keyof api.Interval;
const onlyPayload: Exclude<Fields, "lo" | "hi"> extends never ? true : false = true;
const keys = (value: api.Interval) => {
	const fields = Reflect.ownKeys(value);
	if (!onlyPayload || fields.length !== 2 || !fields.includes("lo") || !fields.includes("hi")) throw Error("Interval exposed non-payload fields");
	return fields.map(String).sort();
};
const zero: api.Interval = {lo: 0n, hi: 0n};
const upper = (1n << 128n) + 1n;
let argument: string[] = [], entries = 0;
const replyWidth = api.callHost(api.withRecovery(value => {
	argument = keys(value); ++entries;
	if (value.lo !== 1n || value.hi !== 3n) throw Error("Wrong installed callback argument");
	return {lo: upper, hi: upper + 7n};
}, zero));
let rejected = false;
try { api.callHost(api.withRecovery(() => ({lo: upper + 1n, hi: upper}), zero)); }
catch (e) { if (!/failed \(5\)/u.test(String(e))) throw e; rejected = true; }
const recovery = api.callHost(api.withRecovery(() => zero, zero));
const echo = api.makeMixedClosure(0n);
try {
	const result = echo(0n, {lo: upper, hi: upper});
	if (result.lo !== upper || result.hi !== upper) throw Error("Lost equal-bound payload");
	console.log(JSON.stringify({argument, result: keys(result), entries, replyWidth: String(replyWidth), rejected, recovery: String(recovery)}));
} finally { echo.dispose(); }
