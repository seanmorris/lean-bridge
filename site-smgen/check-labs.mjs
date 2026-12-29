/** @file Exercise public workbench controls after real generated packages load. */
import assert from 'node:assert/strict';
import yamlExpectations from '../demos/lean-yaml/expected.json' with { type: 'json' };

/**
 * Check interactive results before loading proof or benchmark assets.
 *
 * @param page Active browser document.
 * @param slug Registered demo identifier.
 */
export async function checkLab(page, slug)
{
	if(slug === 'lean-topological-sort')
	{
		const order = page.locator('#schedule .order');
		await order.first().waitFor();
		const initial = await order.locator('span').allTextContents();
		assert.equal(initial.length, 8);
		assert(initial.indexOf('Schema') < initial.indexOf('API'));
		await page.locator('#cycle-preset').click();
		await page.locator('#cycle-groups p').first().waitFor();
		assert.match(await page.locator('#cycle-groups').innerText(), /Schema.*API.*Release/);
		const loop = await page.locator('#schedule .cycle span').allTextContents();
		assert(loop.length > 2);
		assert.equal(loop[0], loop.at(-1));
		await page.locator('#cycle-preset').click();
		await order.first().waitFor();
		assert(await page.locator('#cycle-groups').isHidden());
		assert.deepEqual(await order.locator('span').allTextContents(), initial);
		return;
	}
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
		case 'lean-policy':
		{
			assert.equal(await text('[data-verdict]'), 'Denied by rule');
			assert.equal(await text('[data-grants]'), 'Editor');
			assert.equal(await text('[data-vetoes]'), 'Freeze');
			await click('[data-key="0-2"]');
			assert.equal(await text('[data-verdict]'), 'Allowed');
			await click('[data-loop]');
			assert.equal(await text('[data-effective]'), 'Editor, Writer');
			assert.equal(await text('[data-verdict]'), 'Denied by default');
			await click('[data-key="grant-1"]');
			assert.equal(await text('[data-verdict]'), 'Allowed');
			await click('[data-key="deny-1"]');
			assert.equal(await text('[data-verdict]'), 'Denied by rule');
			await click('[data-clear]');
			assert.equal(await text('[data-effective]'), 'None');
			await click('[data-freeze]');
			assert.equal(await text('[data-vetoes]'), 'Freeze');
			break;
		}
		case 'lean-discount':
		{
			assert.equal(await text('[data-paid="0"]'), '$18.49');
			await click('[data-return="0"]');
			assert.equal(await text('[data-credit]'), '$9.24');
			await click('[data-retry]');
			assert.equal(await text('[data-credit]'), '$9.24');
			assert.match(await text('[data-log]'), /already refunded/);
			await click('[data-return="0"]');
			assert.equal(await text('[data-credit]'), '$18.49');
			assert(await host.locator('[data-return="0"]').isDisabled());
			await click('[data-equal]');
			assert.equal(await text('[data-credit]'), '$0.00');
			assert.deepEqual(await host.locator('[data-share]').allTextContents(), ['$3.34', '$3.33', '$3.33']);
			await click('[data-tamper]');
			assert.match(await text('[data-check-result]'), /Rejected/);
			await host.locator('[data-slider]').fill('2500');
			await host.locator('[data-cart] input').first().uncheck();
			assert.match(await text('[data-note]'), /exceeds/);
			assert(await host.locator('[data-return="1"]').isDisabled());
			await click('[data-reset]');
			assert.equal(await text('[data-coupon]'), '$10.00');
			break;
		}
		case 'lean-life':
		{
			await click('[data-pattern="blinker"]');
			assert.equal(await text('[data-count]'), '3');
			assert.equal(await text('[data-plus]'), '+2');
			await click('[data-step]');
			assert.equal(await text('[data-tick]'), '1');
			await click('[data-clear]');
			const board = host.locator('canvas');
			await board.press('Space');
			assert.equal(await text('[data-count]'), '1');
			await click('[data-step]');
			assert.equal(await text('[data-count]'), '0');
			await click('[data-reset]');
			assert.equal(await text('[data-count]'), '1');
			await click('[data-clear]');
			await board.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
			const box = await board.boundingBox();
			const y = box.y + box.height * 10.5 / 24;
			for(const expected of ['6', '0'])
			{
				await page.mouse.move(box.x + box.width * 10.5 / 40, y);
				await page.mouse.down();
				await page.mouse.move(box.x + box.width * 15.5 / 40, y);
				await page.mouse.up();
				assert.equal(await text('[data-count]'), expected);
			}
			await click('[data-pattern="pulsars"]');
			await click('[data-play]');
			await host.locator('[data-tick]').filter({ hasText: /[1-9]/ }).waitFor();
			await click('[data-play]');
			await settle();
			break;
		}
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
			await click('[data-check]');
			assert.match(await text('[data-verdict]'), /Accepted: 4 pairs, 4 marks/);
			assert.match(await text('.stat'), /4 of 5 parked · Maximum reached/);
			await click('[data-clear]');
			const options = await host.locator('svg').innerHTML();
			for(const [mode, reason] of [
				['invalid', /not an edge/], ['double', /same endpoint/]
				, ['cover', /misses an edge/], ['short', /size differ/]
			]){
				await host.locator('[data-proposal]').selectOption(mode);
				await click('[data-check]');
				assert.match(await text('[data-verdict]'), reason);
				assert.match(await text('.stat'), /0 of 5/);
				assert.equal(await host.locator('svg').innerHTML(), options);
				assert(await host.locator('[data-fallback]').isVisible());
			}
			await click('[data-fallback]');
			await settle();
			assert.match(await text('.stat'), /4 of 5 parked · Maximum reached/);
			assert(await host.locator('[data-fallback]').isHidden());
			await click('input');
			await host.locator('[data-proposal]').selectOption('original');
			await click('[data-check]');
			assert.match(await text('[data-verdict]'), /Accepted: 5 pairs, 5 marks/);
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
			// A changed value starts a new calculation; Cancel shows only while one runs.
			const clients = host.locator('input[name=clients]');
			await clients.fill('150');
			await clients.dispatchEvent('change');
			await click('[data-cancel]');
			assert.equal(await text('output'), 'Canceled');
			await click('[data-reset]');
			await settle();
			assert.equal(await text('.track:last-of-type span'), result);
			break;
		}
		case 'lean-yaml':
		{
			const headline = pattern => host.locator('[data-headline]').filter({ hasText: pattern }).waitFor();
			const press = name => host.getByRole('button', { name, exact: true }).click();
			assert.equal(await host.locator('.yaml-samples button').count(), 11);
			await headline(/^Parsed · 1 document · \d+ values/);
			assert.equal(await host.locator('.yaml-tree').count(), 1);
			// A block of text followed by another key must round-trip through the editor.
			await press('CI workflow');
			await headline(/^Parsed · 1 document/);
			await press('Written back');
			await host.locator('[data-view] pre').filter({ hasText: 'run: |' }).waitFor();
			await press('JavaScript');
			await host.locator('[data-view] pre').filter({ hasText: '["jobs"]' }).waitFor();
			await press('Live View');
			await host.locator('[data-view] pre').filter({ hasText: 'New document' }).waitFor();
			await host.locator('[data-view] input').fill('retries: 77');
			await press('Preview edit in Lean');
			const preview = host.locator('[data-view] pre').filter({ hasText: '77' });
			await preview.waitFor();
			assert.match(await preview.textContent(), /Original after editing[\s\S]+jobs[\s\S]+New document[\s\S]+retries/);
			await press('Written back');
			await press('Two documents');
			await headline(/^Parsed · 2 documents/);
			await press('Missing bracket');
			await headline(/^Refused$/);
			const input = await host.locator('[data-input]').inputValue();
			assert.equal(input, 'tasks: [lint, test\n');
			const expected = yamlExpectations.find(sample => sample.input === input);
			assert.deepEqual(['error', await text('[data-view] pre')], expected.parse);
			assert.equal(await text('[data-line]'), 'Select line 1');
			await click('[data-line]');
			assert.equal(await host.locator('[data-input]').evaluate(
				editor => editor.value.slice(editor.selectionStart, editor.selectionEnd)), 'tasks: [lint, test');
			await press('Nested aliases');
			await host.locator('[data-view] pre').filter({ hasText: '490329064 values' }).waitFor();
			// Text the visitor types, not a sample.
			await host.locator('[data-input]').fill('port: "8080"\ncount: 3\n');
			await headline(/^Parsed · 1 document · 5 values/);
			await press('Values');
			assert.equal(await text('.yaml-value[data-type="string"]'), '"8080"');
			assert.equal(await text('.yaml-value[data-type="integer"]'), '3');
			await press('Canonical');
			assert.equal(await text('[data-view] pre'), '{"port": "8080", "count": "3"}');
			break;
		}
		default: throw Error('No package workbench check: ' + slug);
	}
}
