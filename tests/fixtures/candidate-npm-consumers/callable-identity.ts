import {callUInt32, makeUInt32, retainCallback} from "callables";

let calls = 0;
const captured = 0xffffffff;
const callback = (v: number): number => { calls++; return v + 1; };
if (callUInt32(41, callback) !== 42 || calls !== 1) throw new Error("callback was not invoked once");
const marker = new Error("host");
try { callUInt32(0, () => { throw marker; }); throw new Error("accepted host failure"); }
catch (e) { if (e !== marker) throw e; }
const stale = retainCallback(callback);
try { stale(0); throw new Error("called a released callback"); }
catch (e) { if (!/expired/i.test(String(e))) throw e; }
stale.dispose();
if (calls !== 1) throw new Error("stale callback invoked its host");
const a = makeUInt32(captured), b = makeUInt32(7);
const values = [a(true, 0), b(true, 0), a(false, 9)];
if (values.join(",") !== "4294967295,7,9") throw new Error("lost or aliased capture");
if (!a.dispose() || a.dispose() || !a.disposed) throw new Error("disposal mismatch");
try { a(true, 0); throw new Error("called a released closure"); }
catch (e) { if (!/disposed/i.test(String(e))) throw e; }
if (b(true, 0) !== 7 || !b.dispose()) throw new Error("disposal crossed closures");
if (callUInt32(41, callback) !== 42) throw new Error("failed to recover");
console.log(JSON.stringify({calls, values, expired: true, disposed: true, recovered: 42}));
