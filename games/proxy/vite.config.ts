import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

/** Pravi sw.js sa spiskom svih fajlova iz builda, da igra radi offline posle prvog učitavanja. */
function offline(): Plugin {
  return {
    name: 'proxy-offline',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const pub = readdirSync('public');
      const files = ['./', ...pub.map((f) => './' + f), ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => './' + f)];
      const hash = createHash('sha256').update(files.join()).update(readFileSync('index.html')).update(readFileSync('src/sw.template.js'));
      for (const f of pub) hash.update(readFileSync('public/' + f));
      const source = readFileSync('src/sw.template.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files));
      if (source.includes('__')) this.error('sw.js: nisu popunjena sva mesta u šablonu');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
});
