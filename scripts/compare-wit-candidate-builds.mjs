/** @file WIT-only entry point for existing clean-build verification commands. */
import { writeOwnedBuildComparison } from "./lib/owned-clean-build-comparison.mjs";

process.exitCode = await writeOwnedBuildComparison("wit", process.argv.slice(2));
