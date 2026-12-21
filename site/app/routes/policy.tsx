/** @file Role assignments and inherited denials. */
import PackagePage from "../demos/PackagePage";
import "./policy.css";
const spec = {
	id: "policy"
	, module: "Policy"
	, title: "Role permissions"
	, algorithm: "Role inheritance"
	, summary: "Can an editor publish during a freeze? Change the assigned roles and follow each grant and denial back to its source."
	, names: ["effective_exact","prepared_equivalent","invalid_rejected","evaluate_exact","explanation_exact","explanation_sorted","verdict_exact","grant_preserves_access","deny_preserves_refusal"]
	, description: "A valid policy allows an action exactly when a reachable role grants it and no reachable role denies it. The explanation lists all matching roles in strictly increasing order."
	, work: "one decision on a cycle of 12 roles with 12 rules"
};
/** Render the role editor with its proof and package. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
