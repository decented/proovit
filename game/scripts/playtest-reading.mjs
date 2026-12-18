import assert from 'node:assert/strict';

/** Select the largest text and both reading aids through the keeper's
 * own settings. Use the accessible names so unnamed toggles fail here. */
export async function enlargeText(page, activate = target => target.tap()) {
  const button = name => page.getByRole('button', { name, exact: true });
  await activate(button('Settings'));
  for (const name of ['Text size 1.5', 'Easier reading', 'Stronger colours']) {
    const control = button(name);
    await activate(control);
    assert.equal(await control.getAttribute('aria-pressed'), 'true', name);
  }
  await activate(button('Back'));
  await page.locator('.high-contrast .journey').waitFor();
}

export async function checkLayout(page, where) {
  const overflow = await page.locator('.journey').evaluate(el => el.scrollWidth - el.clientWidth);
  assert.ok(overflow < 2, where + ' horizontal overflow of ' + overflow + 'px');
  const small = await page.locator('.journey button:visible').evaluateAll(buttons => buttons.flatMap(b => {
    if (b.closest('[inert]')) return [];
    const box = b.getBoundingClientRect();
    return box.width < 47.9 || box.height < 47.9 ? [b.className + ' ' + box.width + '×' + box.height] : [];
  }));
  assert.deepEqual(small, [], where + ' has controls below the target size');
  assert.doesNotMatch(await page.locator('body').innerText(), /⟦|\{\w+\}|\bNaN\b|\bundefined\b/);
}
