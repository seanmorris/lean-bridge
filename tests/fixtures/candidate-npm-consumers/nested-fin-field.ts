import {echoArray, first, produceArray, type Packet} from "nestedcheckedrecords";

let accepted = 0, unchanged = 0;
for (let digit = 0n; digit < 10n; digit++) {
    const input: Packet = {digit, word: 12n};
    const [out] = echoArray([input]);
    if (out.digit !== digit || out.word !== 12n) throw new Error("Lost a legal digit");
    accepted++;
    if (input.digit !== digit || input.word !== 12n) throw new Error("Mutated input");
    unchanged++;
}
const refused: string[] = [];
for (const digit of [-1n, 10n]) {
    try { first({digit, word: 12n}); }
    catch (error) {
        if (!(error instanceof Error)) throw error;
        if (digit === 10n && !/digit must be bigint below 10/u.test(error.message)) throw error;
        refused.push(String(digit));
        continue;
    }
    throw new Error("Accepted digit " + digit);
}
const recovered = String(first({digit: 9n, word: 11n}));
const outputDigits = produceArray(15n).map(p => String(p.digit));
console.log(JSON.stringify({accepted, unchanged, refused, recovered, outputDigits}));
