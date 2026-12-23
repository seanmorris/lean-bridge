/** @file Compare ordinary calls with checked copies of an editable form. */
import { width as measure } from "intervals";
import { width, widths } from "intervals/checked";

const form = { lo: 3n, hi: 10n };
const checked = width.tryCreate(form);
if(!checked.ok) throw checked.error;

const batch = widths.create([[form]]);
form.hi = 1n;
if(width.tryCreate(form).ok) throw new Error("Accepted reversed endpoints");
if(width(checked.value) !== 7n || widths(batch)[0][0] !== 7n)
{
	throw new Error("Editing the form changed a checked input");
}

const point = { lo: 3n, hi: 3n };
if(width(width.create(point)) !== 0n || measure(point) !== 0n)
{
	throw new Error("Equal endpoints should have zero width");
}

console.log("Original width:", width(checked.value)); // 7n

/** TypeScript checks the calls in this function, but we never call it. */
void function rejectedExamples() {
	// @ts-expect-error This token belongs to widths, not width.
	width(batch);
	// @ts-expect-error Only the ordinary function accepts a raw object.
	width(point);
	// @ts-expect-error Lean natural numbers use bigint.
	width.create({ lo: 1, hi: 2 });
};
