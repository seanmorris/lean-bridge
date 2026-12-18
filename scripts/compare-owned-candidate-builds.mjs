/** @file Compare one installed package lane from two independent candidate dispatches. */
import { writeOwnedBuildComparison } from "./lib/owned-clean-build-comparison.mjs";

const [profile,...args] = process.argv.slice(2);
process.exitCode = await writeOwnedBuildComparison(profile,args);
