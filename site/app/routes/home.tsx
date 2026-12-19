/**
 * Introduce the bridge and its executable, inspectable algorithm collection.
 *
 * @file
 */

import { Link } from "react-router";
import { DemoCards } from "../components/DemoCards";

/** Describe the prerendered landing page. */
export const meta = () => [{ title: "Lean Bridge | Lean libraries as packages for other languages" }, { name: "description", content: "Run verified algorithms, inspect their Lean proofs, and learn how to package and consume Lean code." }];

/** Show audience-specific entry points without loading an algorithm runtime. */
export default function Home()
{
	return <main className="site-main home-page" id="main-content">
		<header className="home-hero"><div className="home-hero-copy"><h1>Turn a Lean library into packages for other languages</h1>
			<p className="lede">Write and prove a library in Lean. Lean Bridge builds it into a package for each language you choose. An application installs that package with its usual tools and calls the Lean functions from its own code.</p>
			<div className="hero-actions"><Link className="action-link" to="/demos/">Explore the demos →</Link><Link className="text-link" to="/docs/">Read the documentation →</Link></div>
		</div></header>
		<section className="audience-section" aria-labelledby="start-title"><div className="section-heading"><h2 id="start-title">Where to start</h2></div>
			<div className="start-paths"><article className="start-path"><h3>You have a Lean library</h3><p>Create a library or adapt an existing one, check its proofs and publish packages for other languages.</p>
				<ol><li><Link to="/docs/lean/setup/">Set up the toolchain</Link></li><li><Link to="/docs/lean/first-component/">Build your first component</Link>, or <Link to="/docs/lean/existing-package/">Adapt an existing library</Link></li><li><Link to="/docs/publish/">Choose targets and package formats</Link></li></ol>
				<Link className="text-link" to="/docs/lean/">All guides for building and publishing →</Link></article>
			<article className="start-path"><h3>You have an application</h3><p>Install a published package with your language’s tools, import its API and call it from your application.</p>
				<ol><li><Link to="/docs/consume/receive-package/">Use a prepared release</Link></li><li>Follow the guide for your language.</li></ol>
				<Link className="text-link" to="/docs/consume/">All guides for using a package →</Link></article></div>
		</section>
		<section className="business-explainer" aria-labelledby="business-title"><div className="section-heading"><h2 id="business-title">What the proofs change</h2>
			<p>Tests check selected inputs and outputs. A Lean proof covers every input for the property it names. Lean checks the proofs when it compiles the library, and the package is built from that same code.</p></div>
		<div className="explainer-points three-up"><article><h3>Lean rejects changes that break a proof</h3><p>When a code change invalidates a proof, Lean reports an error. The build stops before it produces a package.</p><Link to="/docs/concepts/change-risk/">See a rejected change →</Link></article><article><h3>Reviewers can trace each claim</h3><p>Each demo names its guarantees and exposes the Lean source, theorem names, source hashes, and build receipt.</p><Link to="/docs/concepts/auditable-claims/">Audit a claim →</Link></article><article><h3>The Lean code is not tied to one caller</h3><p>The demos’ Lean APIs accept graphs, sequences, requests, or boxes. A demo page is one caller: it turns its interactive example into those inputs.</p><Link to="/docs/concepts/reusable-cores/">Reuse a core →</Link></article></div>
		<p className="concept-links"><Link to="/docs/concepts/">Explore the concepts →</Link><Link to="/docs/concepts/benchmarks/">Read the benchmarks →</Link><Link to="/docs/concepts/adoption/">Plan an adoption →</Link></p>
		</section>
		<section aria-labelledby="gallery-title"><div className="section-heading"><h2 id="gallery-title">Demos</h2><p>The demos run in a web page, where they need no install to try. The browser is one target among many. Each demo is a Lean module with its proofs, and its page states what the caller does, what Lean does and what Lean proved.</p></div><DemoCards /></section>
	</main>;
}
