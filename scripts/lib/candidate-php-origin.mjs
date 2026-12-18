/** @file Native PHP convenience binding for the shared immutable hosted origin check. */
import { checkInstalledSuiteOrigin,installedSuiteLanes } from "./candidate-installed-origin.mjs";
export { phpOrigin } from "./candidate-installed-origin.mjs";

/**
 * Verify the selected upload against the pinned native PHP job.
 *
 * @param suite - Installed PHP test.
 * @param run - Original workflow run metadata.
 * @param job - Terminal job and step outcomes.
 * @param a - Individual retained upload.
 */
export const checkPhpOrigin=(suite,run,job,a)=>checkInstalledSuiteOrigin(installedSuiteLanes.php,suite,run,job,a);
