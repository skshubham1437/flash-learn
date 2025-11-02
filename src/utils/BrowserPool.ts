import puppeteer, { Browser, Page } from 'puppeteer';
import logger from './logger';

interface PooledBrowser {
  browser: Browser;
  lastUsed: number;
}

/**
 * BrowserPool implements a small pool of Puppeteer Browser instances and provides
 * helpers for acquiring a Page quickly. It reuses browsers where possible and
 * limits total browsers to `maxSize`.
 */
export class BrowserPool {
  private pool: PooledBrowser[] = [];
  private maxSize: number;
  private acquireTimeoutMs: number;

  constructor(maxSize: number = 2, acquireTimeoutMs: number = 15000) {
    this.maxSize = maxSize;
    this.acquireTimeoutMs = acquireTimeoutMs;
  }

  /**
   * Acquire a browser instance from the pool or launch a new one. Waits up to the acquireTimeout
   * if pool is empty and maxSize reached.
   */
  async acquire(): Promise<Browser> {
    // Reuse an idle browser if available
    if (this.pool.length > 0) {
      const pooled = this.pool.pop() as PooledBrowser;
      pooled.lastUsed = Date.now();
      return pooled.browser;
    }

    // If we haven't reached max size, launch a new one
    if (this.currentCount() < this.maxSize) {
      const browser = await puppeteer.launch({ headless: true });
      return browser;
    }

    // Otherwise wait for a browser to be released (simple polling with timeout)
    const deadline = Date.now() + this.acquireTimeoutMs;
    while (Date.now() < deadline) {
      if (this.pool.length > 0) {
        const pooled = this.pool.pop() as PooledBrowser;
        pooled.lastUsed = Date.now();
        return pooled.browser;
      }
      await new Promise(r => setTimeout(r, 100));
    }

    throw new Error('Timed out waiting for available browser in pool');
  }

  /**
   * Release a browser back into the pool; closes it if pool is full or browser is disconnected.
   */
  release(browser: Browser): void {
    try {
      if (!browser || (browser as any).isConnected && !(browser as any).isConnected()) {
        // Already closed or not usable
        try {
          browser.close();
        } catch {}
        return;
      }

      if (this.pool.length < this.maxSize) {
        this.pool.push({ browser, lastUsed: Date.now() });
        return;
      }

      // Pool full — close this browser
      browser.close().catch(() => {});
    } catch (e) {
      logger.warn({ err: e }, 'Error releasing browser back to pool');
      try {
        browser.close();
      } catch {}
    }
  }

  /**
   * Acquire a Page object ready for navigation. Reuses a browser and creates a new page.
   * Caller should close the page once finished; browser should be released via release().
   */
  async newPage(): Promise<{ browser: Browser; page: Page }> {
    const browser = await this.acquire();
    const page = await browser.newPage();
    // Set a default timeout on the page
    page.setDefaultTimeout(30000);
    return { browser, page };
  }

  currentCount(): number {
    return this.pool.length;
  }

  /**
   * Close all idle browsers in the pool.
   */
  async drain(): Promise<void> {
    while (this.pool.length > 0) {
      const pooled = this.pool.pop() as PooledBrowser;
      try {
        await pooled.browser.close();
      } catch (e) {
        // ignore
      }
    }
  }
}

export const browserPool = new BrowserPool(parseInt(process.env.BROWSER_POOL_SIZE || '2', 10));
