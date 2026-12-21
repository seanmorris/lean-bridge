/**
 * Browse the algorithm collection using the same registry as the published routes.
 *
 * @file
 */

import { useState } from "react";
import { Link } from "react-router";
import { docPages } from "../../registry.mjs";
import { DemoCards } from "../components/DemoCards";

/** Describe the searchable algorithm gallery. */
export const meta = () => [{ title: "Demos | Lean Bridge" }];

/** Filter the prerendered collection after hydration. */
export default function Gallery()
{
	const [query, setQuery] = useState("");
	return <main id="main-content" className="site-main gallery-page"><header className="page-intro"><h1>Demos</h1><p className="lede">Small applications, each calling a Lean module with proofs. Each page states what the application does and what Lean does, and shows the proof that Lean checked before the build.</p></header>
		<nav className="demo-guides" aria-label="Demo guides">{docPages.filter(page => page.demoGuide)
			.map(page => <Link key={page.id} to={page.route}>{page.title}</Link>)}</nav>
		<label className="gallery-search">Find a demo<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Algorithm or use case" /></label>
		<DemoCards query={query} /><noscript><p>The complete collection is listed above. Enable JavaScript to run an interactive demo.</p></noscript>
	</main>;
}
