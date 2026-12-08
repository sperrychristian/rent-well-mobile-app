const fs = require('fs');
const path = require('path');

// phone bugs 3: an empty message thread showed upside down on Android because the screen flipped it by hand
// (scaleY -1) on top of the flip the inverted list already does. these fail if a hand flip comes back

const root = path.join(__dirname, '..', '..');

// a flip is a scale, scaleX, or scaleY of -1 in a style
const flip_pattern = /\bscale[XY]?\s*:\s*-\s*1(?![\d.])/;

// files allowed to flip, each with why. empty on purpose, add one only with a reason the list can't do it
const flip_allowlist = {};

// every .js file under the app's folders and App.js, tests left out
function sourceFiles(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return entry.name.endsWith('.js') && !entry.name.endsWith('.test.js') ? [full] : [];
  });
}

const app_files = ['features', 'components', 'navigation', 'store', 'util', 'constants']
  .flatMap((folder) => sourceFiles(path.join(root, folder)))
  .concat([path.join(root, 'App.js')]);

describe('no hand flips', () => {
  test('the pattern catches a flip and leaves the rest alone', () => {
    expect(flip_pattern.test('transform: [{ scaleY: -1 }]')).toBe(true);
    expect(flip_pattern.test('transform: [{ scaleX:-1 }]')).toBe(true);
    expect(flip_pattern.test('{ scale: -1 }')).toBe(true);
    expect(flip_pattern.test('transform: [{ scale: 0.98 }]')).toBe(false);
    expect(flip_pattern.test('scaleY: -1.5')).toBe(false);
  });

  test('no app file flips a view upside down or mirrored', () => {
    const offenders = app_files
      .filter((file) => flip_pattern.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(root, file))
      .filter((file) => !flip_allowlist[file]);
    expect(offenders).toEqual([]);
  });

  test('an inverted list never gets a ListEmptyComponent (the list flips it, so it reads wrong)', () => {
    const offenders = app_files
      .filter((file) => {
        const source = fs.readFileSync(file, 'utf8');
        return /^\s*inverted\b/m.test(source) && source.includes('ListEmptyComponent');
      })
      .map((file) => path.relative(root, file));
    expect(offenders).toEqual([]);
  });
});
