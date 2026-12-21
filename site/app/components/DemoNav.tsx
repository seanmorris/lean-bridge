/**
 * Close a demo page with links to its neighbors in gallery order.
 *
 * @file
 */

import { galleryDemos as demos } from "../../registry.mjs";
import { assetHref } from "../urls";
import "./demo-frame.css";

/**
 * Render previous, gallery, and next links for one demo.
 *
 * @param root0 Component properties.
 * @param root0.slug Manifest slug of the current demo.
 */
export function DemoNav({ slug }: { slug: string })
{
	const index = demos.findIndex(demo => demo.slug === slug);
	const previous = demos[(index + demos.length - 1) % demos.length];
	const next = demos[(index + 1) % demos.length];
	return <nav className="demo-nav" aria-label="More demos">
		<a href={assetHref(previous.canonicalPage)} rel="prev"><span>Previous demo</span><b>{previous.algorithm}</b></a>
		<a href={assetHref("/demos/")} className="demo-nav-all"><span>Gallery</span><b>All {demos.length} demos</b></a>
		<a href={assetHref(next.canonicalPage)} rel="next"><span>Next demo</span><b>{next.algorithm}</b></a>
	</nav>;
}
