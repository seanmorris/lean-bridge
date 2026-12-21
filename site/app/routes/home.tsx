/**
 * Introduce the bridge and its executable, inspectable algorithm collection.
 *
 * @file
 */

import { Link } from "react-router";
import { DemoCards } from "../components/DemoCards";

/** Describe the prerendered landing page. */
export const meta = () => [{ title: "Lean Bridge | Lean libraries as packages for other languages" }, { name: "description", content: "Write and prove a library in Lean. Lean Bridge builds it into packages that other languages install and call like any other library." }];

/** Show audience-specific entry points without loading an algorithm runtime. */
export default function Home()
{
	return <main className="site-main home-page" id="main-content">
		<header className="home-hero"><div className="home-hero-copy"><h1>Turn a Lean library into packages for other languages</h1>
			<p className="lede">Write and prove a library in Lean. Lean Bridge builds it into a package for each language you choose. Each package installs with that language’s usual tools and is called like any other library.</p>
			<div className="hero-actions"><Link className="action-link" to="/demos/">Explore the demos →</Link><Link className="text-link" to="/docs/">Read the documentation →</Link></div>
		</div></header>
		<section className="home-steps" aria-label="From Lean source to an installed package">
			<ol className="value-steps">
				<li><p className="step-name">Lean</p><h3>A proof covers every input</h3>
					<p>Tests check the inputs someone chose. A Lean proof holds for every input of the property it names. Lean checks the proofs each time it compiles the library, so a change that breaks one stops the build before any package is made.</p>
					<Link to="/docs/concepts/change-risk/">See a rejected change →</Link></li>
				<li><p className="step-name">Nix</p><h3>The build can be repeated and checked</h3>
					<p>Nix locks the sources, compilers, and build flags, so a build that runs on it produces the same archives every time, byte for byte, whatever the build machine has installed. The release process builds twice from clean sources and compares the results before anything is published. For every language, the build writes a receipt that lists each archive with its hash.</p>
					<Link to="/docs/concepts/auditable-claims/">Audit a claim →</Link></li>
				<li><p className="step-name">The package</p><h3>It installs like any other library</h3>
					<p>Lean Bridge generates the binding code and an API in each target language, so none of it is written by hand. The package installs with that language’s usual tools, and code that depends on it calls the Lean functions directly. Using it needs neither Lean nor Nix.</p>
					<Link to="/docs/consume/">Use a published package →</Link></li>
			</ol>
			<p className="concept-links"><Link to="/docs/concepts/">Explore the concepts →</Link><Link to="/docs/concepts/benchmarks/">Read the benchmarks →</Link><Link to="/docs/concepts/adoption/">Plan an adoption →</Link></p>
		</section>
		<section className="audience-section" aria-labelledby="start-title"><div className="section-heading"><h2 id="start-title">Getting started</h2></div>
			<div className="start-paths"><article className="start-path"><h3>Publish a Lean library</h3><p>Create a library or adapt an existing one, check its proofs, and publish packages for other languages.</p>
				<ol><li><Link to="/docs/lean/setup/">Set up the toolchain</Link></li><li><Link to="/docs/lean/first-component/">Build your first component</Link>, or <Link to="/docs/lean/existing-package/">Adapt an existing library</Link></li><li><Link to="/docs/publish/">Choose targets and package formats</Link></li></ol>
				<Link className="text-link" to="/docs/lean/">All guides for building and publishing →</Link></article>
			<article className="start-path"><h3>Consume a Lean library</h3><p>Install a published package with your language’s tools, import its API, and call it from your code.</p>
				<ol><li><Link to="/docs/consume/receive-package/">Use a prepared release</Link></li><li>Follow the guide for your language.</li></ol>
				<Link className="text-link" to="/docs/consume/">All guides for using a package →</Link></article></div>
		</section>
		<section aria-labelledby="gallery-title"><div className="section-heading"><h2 id="gallery-title">Demos</h2><p>Each demo is a small application that calls a Lean module with proofs. Its page states what the application does, what Lean does, and what Lean proved.</p></div><DemoCards /></section>
	</main>;
}
