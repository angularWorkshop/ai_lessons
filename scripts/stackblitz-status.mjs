import { spawn } from 'node:child_process';
import { readdirSync, statSync, writeFileSync } from 'node:fs';

let running = false;
let pending = false;
let timer;

function check() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  console.log('Проверяю задание...');
  const env = { ...process.env };
  // Внешний node --test не должен глушить эту проверку.
  delete env.NODE_TEST_CONTEXT;
  // CLI tsx сам подбирает флаги под версию Node, поэтому не зовём node --import напрямую.
  // Все файлы тестов: и прошлых тем, и текущей.
  const files = readdirSync('tests')
    .filter((name) => name.endsWith('.test.ts'))
    .sort()
    .map((name) => `tests/${name}`);
  const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', '--test', ...files], { stdio: 'inherit', env });
  child.on('error', (error) => console.error(error.message));
  child.on('close', (code) => {
    console.log(code === 0 ? 'ASSIGNMENT STATUS: COMPLETED' : 'ASSIGNMENT STATUS: NOT COMPLETED');
    running = false;
    if (pending) {
      pending = false;
      check();
    }
  });
}

// Раз в полсекунды сравниваем время изменения файлов: так видны правки во вложенных папках и новые файлы.
const WATCHED = ['src', 'tests', 'skills', 'evals', 'data'];

function listFiles(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

function snapshot() {
  return WATCHED.flatMap(listFiles)
    .map((path) => {
      try {
        const info = statSync(path);
        return `${path}:${info.mtimeMs}:${info.size}`;
      } catch {
        return '';
      }
    })
    .join('\n');
}

let known = snapshot();
setInterval(() => {
  const current = snapshot();
  if (current === known) return;
  known = current;
  clearTimeout(timer);
  timer = setTimeout(check, 150);
}, 500);
// Метка для платформы: WebContainer запущен, можно класть в проект .env с ключом к модели.
writeFileSync('.edutec-ready', '');
console.log(`Node ${process.version}`);
check();
