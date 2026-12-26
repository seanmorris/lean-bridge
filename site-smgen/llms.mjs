/** @file Assemble the public guides as Markdown without transforming examples. */
import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import { documentationImage, rewriteDocumentationLink } from '../scripts/generate-site-content.mjs';

const markdown = createProcessor({ format: 'md', remarkPlugins: [remarkGfm] });

/**
 * Replace only link destinations, preserving code, tables, and other source text.
 *
 * @param source - Original guide Markdown.
 * @param guide - Registered guide.
 * @param options - Public base URL, source revision, and tracked paths.
 */
export function fullGuide(source, guide, options)
{
	const url = options.baseUrl + guide.route;
	const parts = ['---\n\nSource: <' + url + '>\n\n'];
	let cursor = 0;

	/**
	 * Visit links and reference definitions in source order.
	 *
	 * @param node - Markdown syntax node.
	 */
	function visit(node)
	{
		if(node.type === 'image')
		{
			const { start, end } = node.position;
			const { src } = documentationImage(node.url, guide);
			parts.push(source.slice(cursor, start.offset), '![' + node.alt + '](' + new URL(src, url).href + ')');
			cursor = end.offset;
			return;
		}
		if(node.type === 'link' || node.type === 'definition')
		{
			if(/^(?:https?:|mailto:)/i.test(node.url)) return;
			const target = rewriteDocumentationLink(node.url, guide, options);
			const { start, end } = node.position;
			const afterLabel = node.children?.at(-1)?.position.end.offset ?? start.offset;
			const marker = node.type === 'link' ? '](' : ']:';
			const boundary = source.indexOf(marker, afterLabel);
			const offset = source.indexOf(node.url, boundary + marker.length);
			if(!node.url || boundary < 0 || offset < 0 || offset + node.url.length > end.offset)
				throw new Error('Cannot locate Markdown link in ' + guide.source + ':' + start.line);
			parts.push(source.slice(cursor, offset), new URL(target, url).href);
			cursor = offset + node.url.length;
			return;
		}
		for(const child of node.children ?? []) visit(child);
	}

	visit(markdown.parse(source));
	parts.push(source.slice(cursor));
	return parts.join('');
}
