/**
 * Compare both independent Chromium observations with the original records.
 * Keep the strict replay in verify.mjs separate. This audit describes the
 * recorded recovery difference without changing either record or gate.
 * @file
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {isDeepStrictEqual} from "node:util";

const read = (dir, name) => JSON.parse(readFileSync(join(import.meta.dirname, dir, name + ".json")));
for (const route of ["ordinary", "reviewed"]) {
    const first = read("evidence", route), repeat = read("replay", route);
    const host = read("evidence", route + "-host"), repeatHost = read("replay", route + "-host");
    const stable = ({node, seconds, suiteMilliseconds, ...rest}) => rest;
    assert.deepEqual(stable(repeatHost), stable(host), route + " host");
    assert.equal(repeatHost.route, route);
    assert.deepEqual(repeat.suites, first.suites);
    assert.equal(repeat.faults.length, 12);
    const index = first.faults.findIndex(f => f.scenario === "recursion-in-block");
    assert.ok(index >= 0);
    const event = repeat.faults[index];
    assert.deepEqual(event.nextRun, {crash:"ExitStatus: Program terminated with exit(1)"});
    assert.deepEqual(first.faults[index].afterRefresh, event.nextRun);
    const lost = isDeepStrictEqual(event.afterRefresh, {lost:true});
    assert.equal(lost, ["ordinary"].includes(route), route + " recorded recursion outcome");
    const expected = structuredClone(first);
    if (lost) expected.faults[index].afterRefresh = {lost:true};
    assert.deepEqual(repeat, expected, route + " complete record");
    console.log(route, lost ? "recursion prevented refresh" : "refresh repeated the exit error");
}
