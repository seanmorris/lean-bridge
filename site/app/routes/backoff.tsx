/** @file Thundering herd. */
import PackagePage from "../demos/PackagePage";
const spec = {
	id: "backoff"
	, module: "Backoff"
	, title: "Thundering herd"
	, algorithm: "Exponential backoff with jitter"
	, heading: "The service is back."
	, em: "So is everyone."
	, summary:
		"Replay the same outage under three retry policies. Watch synchronized bursts spread out when each client gets a different delay. No real requests are made."
	, names: ["bounded", "grows", "saturated", "jitter", "exported_delay"]
	, description:
		"The exponential ceiling increases until capped. Each seeded sample is positive and bounded by that ceiling. Individual delays need not increase."
	, work: "128 seeded delay calculations"
};
/** Render the interactive workbench on its canonical route. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
