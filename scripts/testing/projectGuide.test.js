// milestone 3: the guide's two generated sections have to match what the scripts build right now,
// so a new screen or a renamed data function shows up here until the guide is regenerated
import { readGuideBlock } from '../guideBlock';
import { buildNavigationGuide } from '../guideNavigation';
import { buildDataOperations } from '../guideDataOperations';

const regenerate =
  'Run: node --no-warnings --import ./scripts/appModules.mjs scripts/guideNavigation.js --write ' +
  '(and guideDataOperations.js --write)';

describe('docs/sperry_project_guide.md', () => {
  test('the Navigation Guide section is current', () => {
    const block = readGuideBlock('navigation');
    expect(block).not.toBeNull();
    if (block !== buildNavigationGuide().trim()) {
      throw new Error('The Navigation Guide is out of date. ' + regenerate);
    }
  });

  test('the Data Operations section is current and has about 40 rows', () => {
    const block = readGuideBlock('data-operations');
    expect(block).not.toBeNull();
    if (block !== buildDataOperations().trim()) {
      throw new Error('Data Operations is out of date. ' + regenerate);
    }
    const rows = block.split('\n').filter((line) => /^\| \d+ \|/.test(line));
    expect(rows.length).toBeGreaterThanOrEqual(35);
    expect(rows.length).toBeLessThanOrEqual(50);
  });
});

// milestone 3 submission: the hand-written parts of the guide have to be finished, and the repo is
// public, so the sample password must never be in it
describe('docs/sperry_project_guide.md, submission ready', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.resolve(__dirname, '..', '..');
  const guide = fs.readFileSync(path.join(root, 'docs', 'sperry_project_guide.md'), 'utf8');

  test('every required section is there, in order', () => {
    const headings = [
      '# App Access',
      '# Application Summary',
      '# Navigation Guide',
      '# Data Operations',
      '# User Credentials and Roles',
      '# Project Requirements',
    ];
    const places = headings.map((heading) => guide.indexOf('\n' + heading + '\n'));
    places.forEach((place, index) => {
      if (place < 0) {
        throw new Error('The guide is missing the section ' + headings[index]);
      }
    });
    expect([...places].sort((a, b) => a - b)).toEqual(places);
  });

  test('no TODOs or to do checklist are left', () => {
    expect(guide).not.toMatch(/TODO|To do before submitting|- \[ \]/);
  });

  test('App Access has the update link, the APK build link, the API address, and the QR code', () => {
    expect(guide).toMatch(
      /https:\/\/expo\.dev\/accounts\/[^/\s]+\/projects\/[^/\s]+\/updates\/[0-9a-f-]+/,
    );
    expect(guide).toMatch(
      /https:\/\/expo\.dev\/accounts\/[^/\s]+\/projects\/[^/\s]+\/builds\/[0-9a-f-]+/,
    );
    expect(guide).toContain('https://api.rentwell.online');
    expect(guide).toMatch(/Android/);
    expect(guide).toContain('](screenshots/eas-update-qr.png)');
    expect(fs.existsSync(path.join(root, 'docs', 'screenshots', 'eas-update-qr.png'))).toBe(true);
  });

  test('both sample accounts have an email, and the password is never written down', () => {
    expect((guide.match(/### Sample User Account: (Owner|Tenant)/g) || []).length).toBe(2);
    expect(guide).toContain('owner.sample@rentwell.test');
    expect(guide).toContain('tenant.sample@rentwell.test');
    const password_lines = guide.split('\n').filter((line) => /\*\*Password:\*\*/.test(line));
    expect(password_lines.length).toBe(2);
    password_lines.forEach((line) => {
      expect(line).toContain('the sample password is given in the submission notes');
    });
  });

  test('the Project Requirements table has the 11 requirements', () => {
    const section = guide.slice(guide.indexOf('\n# Project Requirements\n'));
    const rows = section.split('\n').filter((line) => /^\| \d+\. /.test(line));
    expect(rows.length).toBe(11);
  });
});
