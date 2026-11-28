import { describe, expect, it } from 'vitest';

import manifestText from '../../../public/manifest.webmanifest?raw';
import serviceWorker from '../../../public/sw.js?raw';
import mainSource from '../../main.tsx?raw';

describe('PWA configuration', () => {
  it('declares a standalone DataPrep application and install icons', () => {
    const manifest = JSON.parse(manifestText) as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };
    expect(manifest).toMatchObject({
      name: 'DataPrep',
      short_name: 'DataPrep',
      display: 'standalone',
      start_url: '/',
    });
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: '/icons/dataprep-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: '/icons/dataprep-512.png', sizes: '512x512', type: 'image/png' }),
    ]));
  });

  it('keeps API and private routes out of the service-worker cache policy', () => {
    expect(serviceWorker).toContain("url.pathname.startsWith('/rest/')");
    expect(serviceWorker).toContain("url.pathname.startsWith('/storage/')");
    expect(serviceWorker).toContain("url.pathname.startsWith('/auth/')");
    expect(serviceWorker).toContain('isPrivatePath(url.pathname)');
    expect(serviceWorker).toContain('MAX_CACHE_AGE');
    expect(serviceWorker).toContain("caches.match('/offline.html')");
    expect(serviceWorker).toContain("cacheWithTimestamp(cache, '/', root)");
    expect(serviceWorker).toContain("if (request.mode === 'navigate')");
    expect(mainSource).toContain("serviceWorker.register('/sw.js')");
  });
});
