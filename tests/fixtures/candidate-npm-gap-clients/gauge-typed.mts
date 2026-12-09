import {Pair,withHosts} from "@example/gauge-records";
import {exercise} from "./calls.mjs";
class Meter {
    constructor(public level: number) {}
    read() { return this.level; }
    identity(): this { return this; }
}
const api = withHosts({Box: Meter}), first = new Meter(11), second = new Meter(29);
const input: Pair<Meter> = new Pair(first,new Uint8Array(),0n,second);
const output: Pair<Meter> = api.flip(input);
const owned: Meter = output.spare;
if (owned !== first || output.lead !== second) throw Error("Wrong typed host field");
function invalid(row: Pair<Meter>) {
    // @ts-expect-error A host-object field does not return a numeric handle.
    const handle: number = row.spare;
    return handle;
}
void invalid;
input.dispose(); output.dispose(); api.dispose();
console.log(JSON.stringify({typedLevel: owned.level,observed: exercise(false)}));
