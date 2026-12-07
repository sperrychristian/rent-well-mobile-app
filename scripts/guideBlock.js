// milestone 3: the project guide has two sections the scripts write for me (navigation and data
// operations), each one between a start and end marker so the rest of the guide stays hand written
import fs from 'node:fs';
import path from 'node:path';

export const guide_path = path.join(process.cwd(), 'docs', 'sperry_project_guide.md');

// the two markers around one generated section
export function markersFor(name) {
  return {
    start: '<!-- generated:' + name + ':start (do not edit by hand) -->',
    end: '<!-- generated:' + name + ':end -->',
  };
}

// what's between a section's markers right now, or null when the markers aren't there
export function readGuideBlock(name) {
  if (!fs.existsSync(guide_path)) {
    return null;
  }
  const text = fs.readFileSync(guide_path, 'utf8');
  const markers = markersFor(name);
  const start = text.indexOf(markers.start);
  const end = text.indexOf(markers.end);
  if (start === -1 || end === -1 || end < start) {
    return null;
  }
  return text.slice(start + markers.start.length, end).trim();
}

// swaps a section's generated markdown in between its markers and leaves everything else alone
export function writeGuideBlock(name, markdown) {
  const text = fs.readFileSync(guide_path, 'utf8');
  const markers = markersFor(name);
  const start = text.indexOf(markers.start);
  const end = text.indexOf(markers.end);
  if (start === -1 || end === -1 || end < start) {
    throw new Error('The guide is missing the ' + name + ' markers: ' + markers.start);
  }
  const next =
    text.slice(0, start + markers.start.length) +
    '\n\n' +
    markdown.trim() +
    '\n\n' +
    text.slice(end);
  fs.writeFileSync(guide_path, next);
}
