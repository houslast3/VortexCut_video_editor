'use strict';
const fs = require('fs');
const path = require('path');
const { getPaths, ensureDir } = require('./paths');
const { safeName } = require('./project');

const CATEGORIES = ['video', 'audio', 'text', 'lut', 'tracking', 'transition'];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|mjs)$/i.test(entry.name) && !entry.name.startsWith('_')) out.push(full);
  }
  return out;
}

class EffectsService {
  constructor(server) {
    this.server = server;
    this.paths = getPaths();
  }

  list() {
    const items = [];
    for (const root of this.paths.effectsDirs) {
      for (const file of walk(root)) {
        const rel = path.relative(root, file);
        const category = rel.split(path.sep)[0];
        if (!CATEGORIES.includes(category)) continue;
        items.push({
          id: path.basename(file).replace(/\.(js|mjs)$/i, ''),
          category,
          name: path.basename(file).replace(/\.(js|mjs)$/i, '').replace(/[-_]/g, ' '),
          file,
          rel,
          builtin: root === this.paths.builtinEffectsDir,
          code: fs.readFileSync(file, 'utf8'),
        });
      }
    }
    return items;
  }

  save(category, filename, code) {
    if (!CATEGORIES.includes(category)) throw new Error('Categoria inválida.');
    // Ignora comentários iniciais (IAs costumam explicar antes do código).
    const body = String(code || '').replace(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n|\/\/[^\n]*$)*\s*/, '');
    if (!/^export\s+default\b/.test(body)) throw new Error('O código precisa ter "export default { ... }".');
    if (/\brequire\s*\(|\bprocess\s*\.|\bchild_process\b/.test(code)) throw new Error('Código contém APIs não permitidas (require/process). Efeitos rodam no renderer sem Node.');
    const clean = safeName(filename).replace(/\.(js|mjs)$/i, '');
    const dir = path.join(this.paths.userEffectsDir, category);
    ensureDir(dir);
    const file = path.join(dir, clean + '.js');
    fs.writeFileSync(file, code, 'utf8');
    return { file, id: clean, category, rel: path.join(category, clean + '.js') };
  }

  delete(file) {
    const resolved = path.resolve(file);
    if (!resolved.toLowerCase().startsWith(this.paths.userEffectsDir.toLowerCase() + path.sep)) {
      throw new Error('Só é possível excluir efeitos do usuário.');
    }
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
    return true;
  }

  read(file) {
    const resolved = path.resolve(file);
    const allowed = this.paths.effectsDirs.some((r) => resolved.toLowerCase().startsWith(path.resolve(r).toLowerCase() + path.sep));
    if (!allowed) throw new Error('Arquivo fora das pastas de efeitos.');
    return fs.readFileSync(resolved, 'utf8');
  }

  assetBase() {
    return this.server.dirUrl(this.paths.assetsDir);
  }

  effectsBase() {
    return this.server.dirUrl(this.paths.userEffectsDir);
  }
}

module.exports = { EffectsService, CATEGORIES };
