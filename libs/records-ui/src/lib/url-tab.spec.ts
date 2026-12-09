import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { urlTab } from './url-tab';

@Component({ template: '' })
class Page {
  readonly tab = urlTab(['overview', 'trips', 'spending'], 'overview');
}

describe('urlTab', () => {
  async function open(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'travel', component: Page }])],
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, Page);
    return { harness, page, router: TestBed.inject(Router) };
  }

  it('reads the tab from the URL, and the first one when it is unknown', async () => {
    expect((await open('/travel?tab=trips')).page.tab()).toBe('trips');
    TestBed.resetTestingModule();
    expect((await open('/travel?tab=nope')).page.tab()).toBe('overview');
  });

  it('follows a link to another tab of the page you are on', async () => {
    const { harness, page } = await open('/travel');
    await harness.navigateByUrl('/travel?tab=spending');
    expect(page.tab()).toBe('spending');
  });

  it('writes the tab in the URL, leaving out the first one', async () => {
    const { page, router } = await open('/travel?x=1');
    page.tab.set('trips', { item: 'a' });
    await new Promise((r) => setTimeout(r));
    expect(router.url).toBe('/travel?x=1&item=a&tab=trips');
    page.tab.set('overview');
    await new Promise((r) => setTimeout(r));
    expect(router.url).toBe('/travel?x=1&item=a');
  });
});
