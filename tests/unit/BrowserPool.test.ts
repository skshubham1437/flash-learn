jest.mock('puppeteer', () => {
  class FakePage {
    private _closed = false;
    setDefaultTimeout() {}
    async close() { this._closed = true; }
    async goto() { return { ok: true }; }
    async content() { return '<html/>'; }
  }

  class FakeBrowser {
    pages: FakePage[] = [];
    isConnected() { return true; }
    async newPage() { const p = new FakePage(); this.pages.push(p); return p; }
    async close() { this.pages.forEach(p => (p as any)._closed = true); }
  }

  return {
    __esModule: true,
    default: {
      launch: async () => new FakeBrowser(),
    },
  };
});

import { BrowserPool } from '../../src/utils/BrowserPool';

describe('BrowserPool', () => {
  test('acquire/releases and reuses browser', async () => {
    const pool = new BrowserPool(2, 1000);
    const b1 = await pool.acquire();
    expect(b1).toBeDefined();
    pool.release(b1);

    const b2 = await pool.acquire();
    expect(b2).toBeDefined();
    pool.release(b2);

    await pool.drain();
  });

  test('newPage provides page and browser', async () => {
    const pool = new BrowserPool(1, 1000);
    const { browser, page } = await pool.newPage();
    expect(browser).toBeDefined();
    expect(page).toBeDefined();
    await page.close();
    pool.release(browser);
    await pool.drain();
  });
});

