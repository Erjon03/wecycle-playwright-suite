import { test, expect } from '../../src/client/fixtures';
import { parsePrice } from '../../src/utils/price';
import { wecycleClientData as data } from '../../projects/wecycle';

/**
 * WeCycle theme/plugin features found in the discovery crawl of 2026-10-30.
 * No orders, no customers, no messages: forms stop at client-side validation,
 * cart tests only use the browser session's cart.
 */
test.describe('WeCycle features', { tag: '@client' }, () => {
  test.skip(process.env.PROJECT !== 'wecycle', 'WeCycle-only tests');

  test.describe('Bike Guide', () => {
    test('quiz recommends a bike type, a frame size and links to the category', async ({ page, bikeGuide }) => {
      await bikeGuide.goto(data.bikeGuidePath);
      await expect(bikeGuide.result).toBeHidden();

      await bikeGuide.answer(data.bikeGuideAnswers);
      await bikeGuide.showRecommendation();

      await expect(bikeGuide.result).toBeVisible();
      await expect(bikeGuide.resultName).toHaveText(data.bikeGuideExpected.name);
      await expect(bikeGuide.resultSize).toHaveText(/\d+–\d+ cm/);
      await expect(bikeGuide.resultLink).toHaveAttribute('href', new RegExp(`${data.bikeGuideExpected.link}$`));
      // every answer shows up in the "Deine Angaben" summary
      await expect(bikeGuide.summaryValues.and(page.locator('.is-empty'))).toHaveCount(0);
    });

    test('back, height limit and reset', async ({ bikeGuide }) => {
      await bikeGuide.goto(data.bikeGuidePath);
      await bikeGuide.answer(data.bikeGuideAnswers);
      await expect(bikeGuide.activeStep).toHaveAttribute('data-step', '4');

      await bikeGuide.height.fill(String(data.bikeGuideHeightMax));
      await bikeGuide.increaseHeight();
      await expect(bikeGuide.height).toHaveValue(String(data.bikeGuideHeightMax));

      await bikeGuide.back();
      await expect(bikeGuide.activeStep).toHaveAttribute('data-step', '3');

      await bikeGuide.reset();
      await expect(bikeGuide.activeStep).toHaveAttribute('data-step', '0');
      await expect(bikeGuide.summaryValues.filter({ hasText: 'offen' })).toHaveCount(await bikeGuide.summaryValues.count());
      await expect(bikeGuide.result).toBeHidden();
    });
  });

  test.describe('Product page', () => {
    test('sticky purchase bar stays visible, shows the product price and adds to cart', async ({ product, wecycleFeatures, offcanvasCart }) => {
      await product.open(data.featureBikePath);
      const name = (await product.name.innerText()).trim();

      await wecycleFeatures.scrollToBottom();
      await expect(wecycleFeatures.stickyBar).toBeInViewport();
      expect(parsePrice(await wecycleFeatures.stickyBarPrice.innerText())).toBe(await product.priceValue());

      await wecycleFeatures.waitForXhr('/checkout/offcanvas', () => wecycleFeatures.stickyBarBuyButton.click());
      await offcanvasCart.expectOpen();
      await expect(offcanvasCart.lineItem(name)).toBeVisible();
    });

    test('tabs switch between description and specifications', async ({ product, wecycleFeatures }) => {
      await product.open(data.featureBikePath);
      const description = wecycleFeatures.tab('Beschreibung');
      const specifications = wecycleFeatures.tab('Spezifikationen');
      const descriptionPane = await wecycleFeatures.paneOf(description);
      const specificationsPane = await wecycleFeatures.paneOf(specifications);

      await expect(description).toHaveAttribute('aria-selected', 'true');
      await expect(descriptionPane).toBeVisible();
      await expect(specificationsPane).toBeHidden();

      await specifications.click();
      await expect(specifications).toHaveAttribute('aria-selected', 'true');
      await expect(specificationsPane).toBeVisible();
      await expect(descriptionPane).toBeHidden();
      for (const label of data.specificationLabels) await expect(specificationsPane).toContainText(new RegExp(label, 'i'));
    });

    test('delivery time and stock status per size', async ({ product, wecycleFeatures }) => {
      await product.open(data.featureBikePath);
      await expect(wecycleFeatures.deliveryInformation).toContainText(data.deliveryTime);
      const options = await wecycleFeatures.sizeOptions.all();
      expect(options.length).toBeGreaterThan(0);
      for (const option of options) await expect(option).toContainText(data.optionStockStatus);

      await product.open(data.soldOutBikePath);
      const soldOut = wecycleFeatures.sizeOptions.filter({ hasText: 'Nicht verfügbar' });
      await expect(soldOut.first()).toBeAttached();
      await expect(soldOut.first()).toHaveClass(/not-combinable/);
    });

    test('"Set vervollständigen" adds an accessory to the cart', async ({ product, wecycleFeatures, offcanvasCart }) => {
      await product.open(data.featureBikePath);
      const item = wecycleFeatures.crossSellingItems.first();
      await expect(item).toBeVisible();
      const name = (await item.locator('.wc-pdp-inline-cross-selling__item-title').innerText()).trim();

      await wecycleFeatures.waitForXhr('/checkout/offcanvas', () => item.getByRole('button', { name: 'Artikel hinzufügen' }).click());
      await offcanvasCart.expectOpen();
      await expect(offcanvasCart.lineItem(name)).toBeVisible();
    });
  });

  test('footer service and legal pages load with a heading', async ({ page }) => {
    test.setTimeout(240_000);
    for (const path of data.footerPages) {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect.soft(response?.status(), path).toBeLessThan(400);
      await expect.soft(page.locator('h1').first(), path).toBeVisible();
      await expect.soft(page, path).not.toHaveTitle(/Exception|Error/i);
    }
  });

  test('password recovery rejects empty and invalid e-mail without sending', async ({ page, cfg }) => {
    const posts: string[] = [];
    page.on('request', (r) => r.method() === 'POST' && r.url().includes('/account/recover') && posts.push(r.url()));
    await page.goto('/account/recover', { waitUntil: 'load' });
    const email = page.locator('#recoverMail');
    const submit = page.locator('.account-recover-password-submit');
    const invalid = new RegExp(cfg.selectors.page.invalidField.replace('.', ''));

    await email.fill('not-an-email');
    await submit.click();
    await expect(email).toHaveClass(invalid);
    await expect(page.locator('#recoverMail-feedback')).toContainText(data.recoverInvalidEmailMessage);

    await email.fill('');
    await submit.click();
    await expect(page.locator('#recoverMail-feedback')).toContainText(data.recoverEmptyMessage);
    await expect(page).toHaveURL(/\/account\/recover$/);
    expect(posts, 'recover form must not be sent').toHaveLength(0);
  });

  test('register: "different shipping address" shows and hides the shipping fields', async ({ page, auth }) => {
    await auth.openRegister();
    const shipping = page.locator('fieldset.register-shipping');
    const toggle = page.locator('label[for="differentShippingAddress"]');
    await expect(shipping).toBeHidden();

    await toggle.click();
    await expect(shipping).toBeVisible();
    await expect(shipping.locator('[name="shippingAddress[firstName]"]')).toBeVisible();

    await toggle.click();
    await expect(shipping).toBeHidden();
  });

  test('empty cart: add by product number (unknown number shows an error)', async ({ page, cfg, cart }) => {
    await cart.open();
    const input = page.locator('#addProductInput');
    const addByNumber = async (number: string) => {
      await input.fill(number);
      await Promise.all([page.waitForEvent('load'), page.locator('#addProductButton').click()]);
    };

    await addByNumber(data.unknownProductNumber);
    await expect(page.locator('.alert-danger')).toContainText(data.unknownProductMessage);
    await cart.expectEmpty();

    const { productNumber, name } = cfg.testData.simpleProduct;
    await addByNumber(productNumber);
    await expect(cart.lineItem(name)).toBeVisible();
    // the field is only offered while the cart is empty
    await expect(input).toBeHidden();
  });
});
