/** @file Keep language and package names ahead of token matches in guide bodies. */
import { SearchReader } from 'smgen-search/reader';
import { BloomReader } from 'smgen-search/bloom-reader';
import { stripWords } from 'smgen-search/helpers';
import { searchDocumentation } from '../site/search.mjs';

// The build injects only the public route, title, group and aliases for each guide.
const guides = import.meta.guides.map(page => ({ ...page, searchText: '' }));

/**
 * Bind a binary index to the current registry. Only registry URLs reach the UI.
 *
 * @param bytes - SMGen search.bin response.
 */
export function openSearch(bytes)
{
	const { corpus } = new SearchReader(bytes);
	const entries = new Map(corpus.map(entry => [entry.path, entry]));
	if(entries.size !== guides.length || corpus.length !== guides.length) throw new Error('Wrong search corpus');
	const filters = guides.map(page => {
		const entry = entries.get(page.route.slice(1) + 'index');
		if(entry?.title !== page.title) throw new Error('Mismatched guide: ' + page.route);
		const filter = BloomReader.fromBinary(entry.index);
		if(filter.k > 32) throw new Error('Invalid search settings');
		return filter;
	});

	return query => {
		const matches = searchDocumentation(guides, query);
		if(matches.length === 6 || query.trim().length < 3) return matches;
		const words = stripWords(query);
		if(!words.length || (words.length === 1 && words[0].length < 3)) return matches;
		// Require all terms. Fuzzy consonant hashes alone conflate many API names.
		for(const [i, filter] of filters.entries())
		{
			if(!matches.includes(guides[i]) && words.every(word => filter.has(word))) matches.push(guides[i]);
			if(matches.length === 6) break;
		}
		return matches;
	};
}
