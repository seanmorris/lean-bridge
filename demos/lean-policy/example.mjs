/** @file Ask whether a contributor can publish during an editorial freeze. */
import { prepare, query } from "@lean-gallery/policy";

const contributor = 0, freeze = 1, publish = 0;
const snapshot = prepare({
	graph: { count: 2, assigned: [contributor], links: [{ child: contributor, parent: freeze }] }
	, rules: [
		{ role: contributor, action: publish, grant: true }
		, { role: freeze, action: publish, grant: false }
	]
});
if("error" in snapshot) throw Error(snapshot.error);
try
{
	const result = query(snapshot.ok, publish);
	console.log(result.verdict.kind, result.vetoes); // vetoed [1]
}
finally
{ snapshot.ok.dispose(); }
