/**
 * Types the browser-safe documentation and demo route registry.
 *
 * @file
 */

/** Describes one existing algorithm demonstration and its retained artifacts. */
export interface Demo
{
	/** Stable directory and algorithm identifier from the gallery manifest. */
	slug: string;
	/** Human-readable algorithm title. */
	title: string;
	/** Application category displayed on gallery cards. */
	category: string;
	/** Manifest availability state. */
	status: string;
	/** Manifest summary shared by gallery entries. */
	summary: string;
	/** Retained standalone directory relative to the published artifact root. */
	entrypoint: string;
	/** Named guarantees selected by the manifest. */
	theorems: readonly string[];
	/** Gallery color token. */
	accent: string;
	/** Plain algorithm name used as the page title. */
	algorithm: string;
	/** Short phrase naming what the demo applies the algorithm to. */
	scenario: string;
	/** Gallery section. */
	group: string;
	/** One sentence stating what Lean proves about the result. */
	guarantee: string;
	/** Work the demo's application does around the Lean call. */
	application: string;
	/** Work this page asks the compiled Lean code to do. */
	lean: string;
	/** All gallery entries use generated packages. */
	runtimeKind: 'package';
	/** Lean module exported by a generated package. */
	module: string;
	/** Preferred user-facing route without the deployment prefix. */
	canonicalPage: string;
	/** Stable raw source, receipt, and runtime artifact directory. */
	artifactBase: string;
	/** Framework hosting the current interactive page. */
	renderingMode: 'react' | 'standalone';
	/** Upstream project of a third-party library. Undefined for the gallery's own algorithms. */
	library?: Readonly<{ name: string; version: string; repository: string; commit: string }>;
	/** Site path that holds the runtime files when they are not at the site root. Empty otherwise. */
	runtimeBase: string;
}

/** Associates a public route with its canonical Markdown source or React hub. */
export interface DocPage
{
	/** Stable generated module identifier. */
	id: string;
	/** Public route without the deployment prefix. */
	route: string;
	/** Canonical Markdown path, or null for an authored React hub. */
	source: string | null;
	/** Navigation and page metadata title. */
	title: string;
	/** Audience group used by documentation navigation. */
	group: string;
	/** Short label in the guide rail; page titles remain descriptive in search. */
	navTitle?: string;
	/** Ordered subdivision within a workflow. */
	section?: string;
	/** Compatibility routes stay available without appearing in navigation or search. */
	legacy?: boolean;
	demoGuide?: boolean;
	/** Supported consumer profiles whose primary documentation lives on this page. */
	consumerIds?: readonly string[];
	/** Alternate reader-facing names that locate a shared guide in search. */
	searchAliases?: readonly string[];
}

export const demos: readonly Demo[];
export const galleryDemos: readonly Demo[];
export const demoGroups: readonly string[];
export const docPages: readonly DocPage[];
export const documentationGroups: readonly string[];
export const prerenderPaths: readonly string[];
export const documentationImages: Readonly<Record<string, string>>;
