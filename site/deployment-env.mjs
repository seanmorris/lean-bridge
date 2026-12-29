/**
 * Print the build setting for the published address, for `$GITHUB_ENV` or
 * `export $(node site/deployment-env.mjs)` before a local Pages build.
 *
 * @file
 */
import { siteBase } from "./deployment.mjs";

console.log("LEAN_BRIDGE_SITE_BASE=" + siteBase);
