/** @file Public Vite plugin configuration. */
import type { Plugin } from "vite";

/** Specialize only production browser builds. Include every lazy component. */
export function specializeLean(options: { components: readonly string[] }): Plugin;
