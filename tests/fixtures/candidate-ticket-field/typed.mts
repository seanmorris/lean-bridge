import type * as Owned from "owned-aggregates";
import {exercise} from "./calls.mjs";
const api = await import("owned-aggregates");
const echo: typeof Owned.echoRecord = row => {
    const returned = api.echoRecord(row);
    const ticket: Owned.Ticket = returned.primary;
    if (api.serial(ticket) !== api.serial(row.primary)) throw new Error("wrong typed field");
    return returned;
};
function invalid(row: Parameters<typeof Owned.echoRecord>[0]) {
    // @ts-expect-error A structural lookalike is not a public Ticket.
    return api.echoRecord({...row, primary: {serial: 0n}});
}
void invalid;
console.log(JSON.stringify(exercise(false, echo)));
