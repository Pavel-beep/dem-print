import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { renderBody, renderHead } from './src/lib/views/index.ts';
import type { SiteConfig } from './src/lib/config.ts';
import type { CaseFrames } from './src/lib/frames.ts';
import { normalizeCaseFrames } from './src/lib/frames.ts';

const root = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(root, 'public', 'config.json');
const framesPath = path.join(root, 'src', 'case-frames.json');

function readConfig(): SiteConfig {
  return JSON.parse(fs.readFileSync(configPath, 'utf8')) as SiteConfig;
}

/** Кадрирование фото «было / стало»: читается с диска при каждом рендере index.html. */
function readFrames(): CaseFrames {
  try {
    return normalizeCaseFrames(JSON.parse(fs.readFileSync(framesPath, 'utf8')));
  } catch {
    return {};
  }
}

/** Вклеивает в index.html статичную разметку, SEO-теги и контакты (работают без JavaScript). */
function demPrintHtml(): Plugin {
  return {
    name: 'dem-print-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const config = readConfig();
        return html
          .replace('<!--head-->', renderHead(config))
          .replace('<!--app-->', renderBody(config, readFrames()));
      },
    },
  };
}

/**
 * Сохранение кадрирования из редактора (?frames=1) в src/case-frames.json.
 * Работает только на dev-сервере: после записи Vite перезагружает страницу.
 */
function demPrintFramesSave(): Plugin {
  return {
    name: 'dem-print-frames-save',
    configureServer(server) {
      server.middlewares.use('/__save-frames', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => {
          body += chunk;
          if (body.length > 64 * 1024) req.destroy();
        });
        req.on('end', () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            const clean = normalizeCaseFrames(JSON.parse(body));
            fs.writeFileSync(framesPath, `${JSON.stringify(clean, null, 2)}\n`, 'utf8');
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true }));
          } catch (error) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: String(error) }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [demPrintHtml(), demPrintFramesSave()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    // Чанк Three.js (~590 КБ, 148 КБ gzip) грузится лениво — только для 3D-блоков.
    chunkSizeWarningLimit: 700,
  },
  worker: { format: 'es' },
});
