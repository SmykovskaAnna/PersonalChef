import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function emitServiceWorker() {
  return {
    name: 'personal-chef-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const workerSource = readFileSync(new URL('./src/service-worker.js', import.meta.url), 'utf8');
        const publicDirectory = new URL('./public/', import.meta.url);
        const manifestUrl = new URL('manifest.webmanifest', publicDirectory);
        const manifest = JSON.parse(readFileSync(manifestUrl, 'utf8'));
        const icons = manifest.icons.map(({ src }) => src.replace(/^\.\//, ''));
        const publicFiles = ['manifest.webmanifest', ...new Set(icons)];
        const bundleFiles = Object.keys(bundle).sort();
        const assets = [...bundleFiles, ...publicFiles];

        // Change the cache version whenever a bundled file, icon, or worker changes
        const hash = createHash('sha256');
        hash.update(workerSource);
        for (const file of bundleFiles) {
          const output = bundle[file];
          hash.update(file);
          hash.update(output.type === 'chunk' ? output.code : output.source);
        }
        for (const file of publicFiles) {
          hash.update(file);
          hash.update(readFileSync(new URL(file, publicDirectory)));
        }

        const version = hash.digest('hex').slice(0, 12);
        const settings = `const buildVersion = ${JSON.stringify(version)};\n`
          + `const assetsToPrecache = ${JSON.stringify(assets)};\n`;

        this.emitFile({
          type: 'asset',
          fileName: 'service-worker.js',
          source: settings + workerSource,
        });
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [emitServiceWorker()],
});