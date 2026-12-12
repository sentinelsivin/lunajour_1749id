// Сборка для выкладки: node build.mjs, затем загрузи папку dist на хостинг.
import { cp, rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const dist = join(root, 'dist');
const files = ['index.html', 'video.html', 'video.webmanifest', 'style.css', 'manifest.webmanifest', 'sw.js', 'icons', 'js', 'fonts', 'templates', 'luts'];

await rm(dist, { recursive: true, force: true });
await mkdir(dist);
for (const name of files) await cp(join(root, name), join(dist, name), { recursive: true });
// номер выкладки: открытое приложение сверяет его с сайтом и предлагает перезапуститься, когда вышло обновление
await writeFile(join(dist, 'version.txt'), String(Date.now()));
console.log('Готово: папка dist');
