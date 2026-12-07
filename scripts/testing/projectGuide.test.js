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
