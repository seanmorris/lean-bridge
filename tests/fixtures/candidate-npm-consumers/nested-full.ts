/** @file Exercise the public checked fields and the erased proof against an installed full package. */
import {first, inHolder, produceArray, type Holder, type Packet} from "nestedcheckedrecords";

function compileOnly(p: Packet): void {
    // @ts-expect-error The erased proof field has no public declaration.
    void p.linked;
    // @ts-expect-error Checked Nat payloads use bigint.
    first({digit: 2, word: 3n});
}
void compileOnly;
const packets: ReadonlyArray<Packet> = produceArray(4n);
if (packets.length !== 2) throw new Error("Wrong nested output length");
const fields = Object.keys(packets[0]).sort();
if (!packets.every(p => Object.keys(p).sort().join(",") === "digit,word")) throw new Error("Unexpected packet fields");
const rejected: string[] = [];
function rejects(name: string, packet: Packet, diagnostic: RegExp): void {
    try { first(packet); }
    catch (err) {
        if (!(err instanceof Error) || !diagnostic.test(err.message)) throw err;
        rejected.push(name);
        return;
    }
    throw new Error("Invalid packet accepted: " + name);
}
// Structural typing permits a variable with an extra field; the installed boundary must still refuse it.
const forged = {digit: 2n, word: 3n, linked: true};
rejects("proof", forged, /does not match the declared copied fields/u);
rejects("digit", {digit: 10n, word: 10n}, /digit must be bigint below 10/u);
rejects("word", {digit: 0n, word: 0n}, /was rejected by NestedCheckedRecords\.mkWord$/u);
rejects("relation", {digit: 3n, word: 1n}, /was rejected by NestedCheckedRecords\.mkPacket$/u);
const recovered: bigint = first({digit: 2n, word: 3n});
const holder: Holder = {packet: {digit: 3n, word: 1n}, tag: 9n};
const nested: bigint = inHolder(holder);
if (holder.packet.word !== 1n) throw new Error("Nested normalization mutated a caller-owned field");
console.log(JSON.stringify({fields, digits: packets.map(p => String(p.digit)), words: packets.map(p => String(p.word)), rejected, recovered: String(recovered), nested: String(nested)}));
