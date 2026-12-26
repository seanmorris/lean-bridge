import { width as ordinary } from "intervals";
import { width, widths } from "intervals/checked";

const interval = { lo: 3n, hi: 10n };
const token = width.create(interval);
const rows = widths.create([[interval]]);
if (width(token) !== 7n || widths(rows)[0][0] !== 7n) throw Error("Wrong distance");
const invalid = width.tryCreate({ lo: 10n, hi: 3n });
if (invalid.ok) throw Error("Reversed endpoints accepted");
const error = invalid.error;
if (!(error instanceof Error) || !("code" in error) || error.code !== "interval.reversed")
  throw Error("Missing rejection code");
if (ordinary(interval) !== 7n || width(token) !== 7n) throw Error("Failed recovery");

if (false) {
  // @ts-expect-error: Ordinary data has not been checked.
  width(interval);
  // @ts-expect-error: An empty object cannot stand in for a token.
  width({});
  // @ts-expect-error: A token belongs to exactly one operation.
  width(rows);
  // @ts-expect-error: Natural numbers use bigint.
  width.create({ lo: 1, hi: 2 });
}
