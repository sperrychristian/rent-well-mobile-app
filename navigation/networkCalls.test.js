import fs from 'fs';
import path from 'path';

// milestone 3 device fixes (the sweep): every network call goes through the three files built for it, so
// the token, the timeout, the retries, and the demo's "no network" rule live in one place each

const root = path.join(__dirname, '..');
const allowed_files = ['util/api.js', 'util/uploads.js', 'util/weather.js'];
const folders = ['features', 'components', 'store', 'navigation', 'util', 'constants'];

// every .js file under a folder, tests left out
function sourceFiles(folder) {
  if (!fs.existsSync(folder)) {
    return [];
  }
  const found = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...sourceFiles(full));
    } else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
      found.push(full);
    }
  }
  return found;
}

// the code with its line comments taken out, so a comment that mentions fetch() doesn't count
function withoutComments(source) {
  return source
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

test('fetch is only called in util/api.js, util/uploads.js, and util/weather.js', () => {
  const files = folders
    .flatMap((folder) => sourceFiles(path.join(root, folder)))
    .concat([path.join(root, 'App.js')]);
  const offenders = files
    .map((file) => path.relative(root, file).split(path.sep).join('/'))
    .filter((name) => !allowed_files.includes(name))
    .filter((name) =>
      /\bfetch\(/.test(withoutComments(fs.readFileSync(path.join(root, name), 'utf8'))),
    );
  expect(offenders).toEqual([]);
});
