/** @file Replay the WIT Meters object IO profile from its exact successful hosted producer. */
import {meterLane,meterOrigin,meterReports} from "./lib/candidate-wit-meters-replay.mjs";
import {replayWitOriginal} from "./lib/candidate-wit-original.mjs";

await replayWitOriginal({
	suite: "meters",lane: meterLane,origin: meterOrigin,reports: meterReports
	, scope: "hosted-wit-guest-owned-record-fields"
	, files: ["tests/fixtures/candidate-wit-meters/application.wat.in","tests/fixtures/candidate-wit-meters/public.binding-ir.json"]
	, routes: ["peer","ordinary","reviewed"],executions: 6
},process.argv.slice(2));
