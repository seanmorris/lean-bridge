/**
 * Render the canonical reference-type-evidence guide in the shared documentation shell.
 *
 * @file
 */

import Content from "../../../../build/site-content/reference-type-evidence.mjs";
import Documentation from "../../components/Documentation";
export { meta } from "../../components/Documentation";

/** Load this guide's static content without an algorithm runtime. */
export default function Guide()
{
	return <Documentation Content={Content} />;
}
