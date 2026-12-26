/** @file Use source-level binders in fresh recursive PHP probes without rewriting retained consumers. */
import assert from "node:assert/strict";

/**
 * The original probes also authenticate the September package reports.
 * Only new builds use Lean's binder names from Recursive.lean.
 *
 * @param source - Original native or Wasm PHP consumer.
 */
export function namedPhpGraphConsumer(source)
{
	const positional = "($request['path'] === 'reviewed-ir' ? 'value' : 'arg') . $index";
	assert.equal(source.split(positional).length, 2, "Expected one recursive parameter check");
	return source.replace(positional, `$request['path'] === 'reviewed-ir' ? 'value' . $index
            : ($name === 'join_trees' ? ['left', 'right'][$index] : 'value')`);
}
