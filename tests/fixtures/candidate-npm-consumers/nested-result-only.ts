/** @file Observe actual proof-free packets and the absence of checked inputs on the result-only package. */
import * as api from "nestedcheckedrecords";

function compileOnly(p: api.Packet): void {
    // @ts-expect-error Erased proof is not publicly readable.
    void p.linked;
    // @ts-expect-error The result-only package does not declare input exports.
    api.first(p);
}
void compileOnly;
const packets: ReadonlyArray<api.Packet> = api.produceArray(4n);
if (packets.length !== 2) throw new Error("Wrong nested output length");
const fields = Object.keys(packets[0]).sort();
if (!packets.every(p => Object.keys(p).sort().join(",") === "digit,word")) throw new Error("Unexpected packet fields");
console.log(JSON.stringify({fields, digits: packets.map(p => String(p.digit)), words: packets.map(p => String(p.word)), noInput: !("first" in api)}));
