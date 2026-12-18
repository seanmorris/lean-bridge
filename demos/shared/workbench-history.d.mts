/**
 * Save and restore workbench inputs for a single browser history entry.
 *
 * @file
 */

export function previousInputs(): object | undefined;
export function rememberInputs(read: () => object | undefined): () => void;
