import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// Vite has already bundled every module; inline its local assets for file:// play.
const gameDir = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(gameDir, 'dist');
let html = await readFile(resolve(dist, 'index.html'), 'utf8');
html = await replaceAsset(html, /<link\b[^>]*href="([^"]+\.css)"[^>]*>/, path => readFile(resolve(dist, path.replace(/^\//, '')), 'utf8'), 'style');
html = await replaceAsset(html, /<script\b[^>]*src="([^"]+\.js)"[^>]*><\/script>/, path => readFile(resolve(dist, path.replace(/^\//, '')), 'utf8'), 'script');
const script = html.match(/<script>[\s\S]*?<\/script>/)[0];
html = html.replace(script, '').replace('</body>', `${script}\n  </body>`);
await writeFile(resolve(dist, 'standalone.html'), html);
console.log('离线试玩：dist/standalone.html（可双击打开）');

async function replaceAsset(source, pattern, read, tag) {
  const match = source.match(pattern);
  if (!match) throw new Error(`构建缺少 ${tag} 资源`);
  const content = (await read(match[1])).replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
  return source.replace(pattern, () => `<${tag}>${content}</${tag}>`);
}
