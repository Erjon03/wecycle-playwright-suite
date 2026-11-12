import { expect, type Locator } from '@playwright/test';
import { BasePage } from '../pages/BasePage';
import { parsePrice } from '../utils/price';

/** WeCycle product page extras: financing tab (Consors Finanz). */
export class WecycleProductPage extends BasePage {
  get financingTab(): Locator {
    return this.$('.wc-pdp-tabs__navigation-link[href^="#financing-tab"]').first();
  }
  get financingSummary(): Locator {
    return this.$('.wc-financing-summary').first();
  }
  get financingRows(): Locator {
    return this.financingSummary.locator('.wc-financing-summary__row');
  }

  async openFinancing(): Promise<void> {
    await this.financingTab.click();
    await expect(this.financingSummary).toBeVisible();
  }
}

export interface SalePrice {
  current: number;
  old: number;
  discountPercent: number;
}

/** WeCycle listing extras: "Artikel pro Seite" dropdown and sale prices in the product boxes. */
export class WecycleListingPage extends BasePage {
  get limitToggle(): Locator {
    return this.$('.wecycle-listing-limit__toggle').locator('visible=true').first();
  }
  get currentLimit(): Locator {
    return this.$('[data-wecycle-listing-limit-current]').locator('visible=true').first();
  }

  async chooseLimit(limit: number): Promise<void> {
    await this.limitToggle.click();
    await this.$(`[data-wecycle-listing-limit-value="${limit}"]`).locator('visible=true').first().click();
  }

  /** Product boxes that show an old (crossed-out) price next to the current one. */
  get discountedBoxes(): Locator {
    return this.$(this.s.listing.productBox).filter({ has: this.page.locator('.wecycle-product-box__price-old') });
  }

  async salePrices(): Promise<SalePrice[]> {
    const boxes = await this.discountedBoxes.all();
    const prices: SalePrice[] = [];
    for (const box of boxes) {
      const [current, old, discount] = await Promise.all([
        box.locator('.wecycle-product-box__price-current').first().innerText(),
        box.locator('.wecycle-product-box__price-old').first().innerText(),
        box.locator('.wecycle-product-box__price-discount').first().innerText(),
      ]);
      // "-23 %" → 23
      prices.push({ current: parsePrice(current), old: parsePrice(old), discountPercent: Math.abs(parseInt(discount.replace(/[^\d-]/g, ''), 10)) });
    }
    return prices;
  }
}

/** WeCycle product page: sticky purchase bar, description tabs, size dropdown stock, "Set vervollständigen". */
export class WecycleProductFeatures extends BasePage {
  get stickyBar(): Locator {
    return this.$('[data-wc-pdp-sticky-purchase-bar]').first();
  }
  get stickyBarPrice(): Locator {
    return this.stickyBar.locator('.wc-pdp-sticky-purchase-bar__current-price');
  }
  get stickyBarBuyButton(): Locator {
    return this.stickyBar.getByRole('button', { name: 'In den Warenkorb' });
  }

  tab(label: string): Locator {
    return this.$('.wc-pdp-tabs__navigation-link').filter({ hasText: label }).first();
  }
  /** Bootstrap tab pane belonging to a tab link (href="#<id>"). */
  async paneOf(tab: Locator): Promise<Locator> {
    const href = await tab.getAttribute('href');
    return this.page.locator(`[id="${href!.slice(1)}"]`);
  }

  get deliveryInformation(): Locator {
    return this.$('.product-detail-delivery-information .delivery-information').first();
  }
  get sizeOptions(): Locator {
    return this.$('.wc-pdp-configurator__select-option');
  }

  get crossSellingItems(): Locator {
    return this.$('.wc-pdp-inline-cross-selling__item').locator('visible=true');
  }

  async scrollToBottom(): Promise<void> {
    await this.$('.wecycle-faq').first().scrollIntoViewIfNeeded();
  }
}

/** "Welches Rad passt zu dir?" quiz on the Bike Guide CMS page. */
export class WecycleBikeGuidePage extends BasePage {
  get activeStep(): Locator {
    return this.$('.wcg-step.is-active');
  }
  get height(): Locator {
    return this.$('#wcg-h');
  }
  get inseam(): Locator {
    return this.$('#wcg-i');
  }
  get result(): Locator {
    return this.$('#wcg-result');
  }
  get resultName(): Locator {
    return this.$('#wcg-res-name');
  }
  get resultSize(): Locator {
    return this.$('#wcg-res-size');
  }
  get resultLink(): Locator {
    return this.$('#wcg-res-link');
  }
  get summaryValues(): Locator {
    return this.$('#wcg-summary-rows .wcg-summary-val');
  }

  option(field: string, value: string): Locator {
    return this.$(`.wcg-option[data-field="${field}"][data-value="${value}"]`);
  }

  /** Answers the four questions in order; each answer moves the quiz to the next step. */
  async answer(answers: Record<string, string>): Promise<void> {
    for (const [field, value] of Object.entries(answers)) {
      const step = Number(await this.activeStep.getAttribute('data-step'));
      await this.option(field, value).click();
      await expect(this.activeStep).toHaveAttribute('data-step', String(step + 1));
    }
  }

  async increaseHeight(): Promise<void> {
    await this.$('[data-adjust="height"][data-delta="1"]').click();
  }

  async showRecommendation(): Promise<void> {
    await this.$('#wcg-submit').click();
  }

  async back(): Promise<void> {
    await this.activeStep.locator('.wcg-step-back').click();
  }

  async reset(): Promise<void> {
    await this.$('#wcg-reset').click();
  }
}
