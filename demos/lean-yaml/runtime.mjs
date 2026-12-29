/** @file The generated npm exports for the YAML demo, and the limits its Lean wrapper states. */
import { plainDocuments } from "./plain.mjs";

// The package is linked against the adoption guide's shared runtime, which the site publishes under
// assets/constraints. In the repository the bundle sits beside that guide's.
const published = "../assets/constraints/lean-yaml/runtime/lean-yaml.mjs";
const repository = "../../site-smgen/constraints/bundle/lean-yaml/runtime/lean-yaml.mjs";
// A worker has a location and no document, so test for the location.
export const { normalize, canonical, parse } = await import(globalThis.location ? published : repository);

/**
 * Read one YAML stream as an array of ordinary host values.
 *
 * @param input YAML stream text.
 */
export const parsePlain = input => plainDocuments(parse(input));

/** `Yaml.maxBytes`, `Yaml.maxTokens`, `Yaml.maxDepth`, and `Yaml.maxNodes` in Yaml.lean. The test compares them. */
export const limits = Object.freeze({ bytes: 262144, tokens: 4096, depth: 32, nodes: 2048 });
