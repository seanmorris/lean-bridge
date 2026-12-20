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
		<section className="home-steps" aria-labelledby="steps-title"><div className="section-heading"><h2 id="steps-title">What each step adds</h2>
			<p>A library goes from Lean source to an installed package in three steps.</p></div>
		<ol className="value-steps">
			<li><p className="step-name">Lean</p><h3>A proof covers every input</h3>
				<p>Tests check the inputs someone chose. A Lean proof holds for every input of the property it names. Lean checks the proofs each time it compiles the library, so a change that breaks one stops the build before any package is made.</p>
				<Link to="/docs/concepts/change-risk/">See a rejected change →</Link></li>
			<li><p className="step-name">Nix</p><h3>The build can be repeated and checked</h3>
				<p>Nix builds the npm package from locked inputs that name the exact sources, compilers and flags, so the result does not depend on what the machine has installed. Publishing it builds the source twice and stops if the two results differ. For every language, the build writes a receipt that lists each archive with its hash.</p>
				<Link to="/docs/concepts/auditable-claims/">Audit a claim →</Link></li>
			<li><p className="step-name">The package</p><h3>The application installs it like any other</h3>
				<p>Lean Bridge generates the binding code and an API in the application’s language, so none of it is written by hand. The application installs the package with its usual tools and calls the Lean functions from its own code. That side needs neither Lean nor Nix.</p>
				<Link to="/docs/consume/">Use a published package →</Link></li>
		</ol>
		<p className="concept-links"><Link to="/docs/concepts/">Explore the concepts →</Link><Link to="/docs/concepts/benchmarks/">Read the benchmarks →</Link><Link to="/docs/concepts/adoption/">Plan an adoption →</Link></p>
		</section>
		<section className="audience-section" aria-labelledby="start-title"><div className="section-heading"><h2 id="start-title">Where to start</h2></div>
			<div className="start-paths"><article className="start-path"><h3>You have a Lean library</h3><p>Create a library or adapt an existing one, check its proofs and publish packages for other languages.</p>
				<ol><li><Link to="/docs/lean/setup/">Set up the toolchain</Link></li><li><Link to="/docs/lean/first-component/">Build your first component</Link>, or <Link to="/docs/lean/existing-package/">Adapt an existing library</Link></li><li><Link to="/docs/publish/">Choose targets and package formats</Link></li></ol>
				<Link className="text-link" to="/docs/lean/">All guides for building and publishing →</Link></article>
			<article className="start-path"><h3>You have an application</h3><p>Install a published package with your language’s tools, import its API and call it from your application.</p>
				<ol><li><Link to="/docs/consume/receive-package/">Use a prepared release</Link></li><li>Follow the guide for your language.</li></ol>
				<Link className="text-link" to="/docs/consume/">All guides for using a package →</Link></article></div>
		</section>
		<section aria-labelledby="gallery-title"><div className="section-heading"><h2 id="gallery-title">Demos</h2><p>Each demo is a small application that calls a Lean module with proofs. Its page states what the application does, what Lean does and what Lean proved.</p></div><DemoCards /></section>
	</main>;
}
