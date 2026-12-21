/** @file Proportional allocation and cumulative returns. */
import PackagePage from "../demos/PackagePage";
import "./discount.css";
const spec = {
	id: "discount"
	, module: "Discount"
	, title: "Discounts and partial refunds"
	, algorithm: "Proportional allocation"
	, summary: "Split a coupon across a cart, return part of a line, and retry the refund. Follow the last cent from checkout to the amount paid back."
	, names: ["quota_step","distribute_spec","allocation_exact","validate_iff","prepared_equivalent","refund_checked","repeated_return","refunds_bounded","full_return"]
	, description: "Every accepted split assigns the exact discount within eligible prices. Cumulative refunds never exceed what the customer paid for a line when each request uses the saved return count."
	, work: "a coupon split across a 24-line cart"
};
/** Render the proof, package, and workbench together. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
