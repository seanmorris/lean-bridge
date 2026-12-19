/** @file Exercise public workbench controls after real generated packages load. */
import assert from 'node:assert/strict';

/**
 * Check interactive results before loading proof or benchmark assets.
 *
 * @param page Active browser document.
 * @param slug Registered demo identifier.
 */
export async function checkLab(page, slug)
{
	if(slug === 'lean-dijkstra')
	{
		await page.locator('#status.ready').waitFor();
		await page.locator('.cell.path').first().waitFor();
		await page.locator('#use-it .usage-receipt').waitFor();
		assert.match(await page.locator('#use-it [aria-label="Generated function declarations"]').innerText(), /prepareBytes\(/);
		return;
	}
	const host = page.locator('.lab-host');
	const click = selector => host.locator(selector).click();
	const text = selector => host.locator(selector).innerText();
	const settle = () => page.locator('.lab-host[data-running=false]').waitFor();
	await settle();
	switch(slug)
	{
		case 'lean-rendezvous':
			await click('[data-d="4"]');
			await settle();
			assert.match(await text('.surface:last-child .stat'), /moved/);
			assert.equal(await text('.surface:last-child .counts span:last-child'),
				'5: ' + parseInt(await text('.surface:last-child .stat'), 10));
			await click('[data-d="4"]');
			await settle();
			break;
		case 'lean-ring':
			await host.locator('input').press('Home');
			await click('[data-add]');
			assert.equal(await text('.track strong'), 'Frame 0');
			assert.equal(await host.locator('input').getAttribute('max'), '1');
			await click('[data-step]');
			assert.equal(await text('.track strong'), 'Frame 1');
			break;
		case 'lean-matching':
		{
			assert.match(await text('.stat'), /4 of 5/);
			await click('[data-solve]');
			await settle();
			assert.match(await text('.stat'), /5 of 5/);
			await click('input');
			await click('[data-solve]');
			await settle();
			assert.match(await text('.stat'), /4 of 5/);
			const links = await host.locator('svg').boundingBox();
			const gates = await host.locator('.gates').boundingBox();
			assert.equal(links.height, gates.height);
			break;
		}
		case 'lean-voxel':
			assert.match(await text('.track strong'), /Missed first wall/);
			await click('[data-tie]');
			assert.match(await text('.track strong'), /Exact: clear/);
			await click('[data-step]');
			assert.match(await text('output'), /Visit 1 \/ 8/);
			break;
		case 'lean-backoff':
		{
			const result = await text('.track:last-of-type span');
			assert.match(result, /served/);
			await click('[data-start]');
			await click('[data-cancel]');
			assert.equal(await text('output'), 'Cancelled');
			await click('[data-reset]');
			await settle();
			assert.equal(await text('.track:last-of-type span'), result);
			break;
		}
		default: throw Error('No package workbench check: ' + slug);
	}
}
