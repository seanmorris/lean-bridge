/**
 * Typed boundary for the DOM-free JavaScript and TypeScript formatter.
 *
 * @file
 */

/**
 * Render escaped JavaScript or TypeScript source as syntax-highlighted HTML.
 * The text of the result equals the source.
 *
 * @param source Exact source text.
 * @param options Formatting choices.
 * @param options.typescript Also mark TypeScript's own keywords and built-in type names.
 */
export function highlightScript(source: string, options?: { typescript?: boolean }): string;
