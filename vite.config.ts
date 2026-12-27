import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
let commit = 'dev';
try { commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* no commits yet */ }

/** Emits the service worker with a list of every built file, so the app works offline. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './help.html', './rescue.html',
      ...Object.keys(bundle).filter(f => f !== 'index.html' && !f.endsWith('.map')).map(f => './' + f)];
    const source = readFileSync('src/sw.js', 'utf8')
      .replace('__VERSION__', `${version}-${commit}`).replace('__FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    const rescue = readFileSync('src/rescue.html', 'utf8').replace('__VERSION__', `${version}-${commit}`).replace('__FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'rescue.html', source: rescue });
  },
});

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(`${version} (${commit})`) },
  build: { target: 'safari16', assetsInlineLimit: 0 },
  plugins: [offline()],
});
