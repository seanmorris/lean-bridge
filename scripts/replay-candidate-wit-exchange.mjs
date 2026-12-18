/** @file Rebuild and execute the two authenticated original WIT callback packages outside their producer. */
import {exchangeLane,exchangeOrigin,exchangeUpload} from "./lib/candidate-wit-exchange-origin.mjs";
import {checkExchangeReports} from "./lib/candidate-wit-exchange-reports.mjs";
import {replayWitOriginal} from "./lib/candidate-wit-original.mjs";

await replayWitOriginal({
	suite: "exchange",lane: exchangeLane,reports: checkExchangeReports
	, origin: (...args)=>exchangeOrigin(...args,exchangeUpload)
	, scope: "hosted-wit-guest-object-exchange"
	, files: [
		"scripts/lib/candidate-wit-exchange-guests.mjs"
		, "tests/fixtures/candidate-wit-exchange/application.wat.in"
		, "tests/fixtures/candidate-wit-exchange/provider.wat.in"
		, "tests/fixtures/candidate-wit-exchange/workshop.binding-ir.json"
	]
	, routes: ["ordinary","reviewed"],executions: 12
},process.argv.slice(2));
