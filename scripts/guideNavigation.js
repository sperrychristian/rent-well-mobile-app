// milestone 3: writes the Navigation Guide section of docs/sperry_project_guide.md from
// navigation/navigationMap.js, the same map App.js, the tests, and the diagram use, so the guide
// can't drift from the real app
//   node --no-warnings --import ./scripts/appModules.mjs scripts/guideNavigation.js           prints it
//   node --no-warnings --import ./scripts/appModules.mjs scripts/guideNavigation.js --write   puts it in the guide
import { navigation_map, hubs, initial_routes } from '../navigation/navigationMap.js';
import { writeGuideBlock } from './guideBlock.js';

const role_names = { owner: 'Landlord', tenant: 'Tenant' };

// a screen's header title, the words a grader sees at the top of the screen
function titleOf(route_name) {
  return navigation_map[route_name] ? navigation_map[route_name].title : route_name;
}

// true when this role can see the screen (its own screens plus the shared ones)
function isForRole(route_name, role) {
  const screen = navigation_map[route_name];
  return screen.role === role || screen.role === 'shared';
}

// every way into a screen for one role: "Dashboard (Work Orders card)", demo-only edges left out
function waysInto(route_name, role) {
  const ways = [];
  Object.keys(navigation_map).forEach((from_name) => {
    if (from_name === route_name || !isForRole(from_name, role)) {
      return;
    }
    navigation_map[from_name].edges.forEach((edge) => {
      if (edge.to !== route_name || edge.demo || (edge.roles && !edge.roles.includes(role))) {
        return;
      }
      const way = titleOf(from_name) + ' (' + edge.label + ')';
      if (!ways.includes(way)) {
        ways.push(way);
      }
    });
  });
  return ways;
}

// pipes would break a table cell, so I swap them for slashes
function cell(text) {
  return String(text).replace(/\|/g, '/');
}

// the tab bar, drawer, and detail screens for one role
function roleSection(role) {
  const role_hubs = hubs[role];
  const lines = [];
  lines.push('### ' + role_names[role] + ' side');
  lines.push('');
  lines.push(
    'Opens on **' +
      titleOf(initial_routes[role]) +
      '**. The tab bar is always at the bottom. The drawer opens from the menu button at the top left (on a tablet 768 points or wider it stays open).',
  );
  lines.push('');
  lines.push('**Tab bar (left to right)**');
  lines.push('');
  lines.push('| Tab | Screen title |');
  lines.push('| --- | --- |');
  role_hubs.tabs.forEach((route_name) => {
    const screen = navigation_map[route_name];
    lines.push('| ' + cell(screen.nav_label) + ' | ' + cell(screen.title) + ' |');
  });
  lines.push('');
  lines.push('**Drawer**');
  lines.push('');
  lines.push('| Drawer section | Item | Screen title |');
  lines.push('| --- | --- | --- |');
  role_hubs.drawer.forEach((section) => {
    section.screens.forEach((route_name) => {
      const screen = navigation_map[route_name];
      lines.push(
        '| ' +
          cell(section.title) +
          ' | ' +
          cell(screen.nav_label) +
          ' | ' +
          cell(screen.title) +
          ' |',
      );
    });
  });
  lines.push('');
  lines.push('**Detail and form screens** (they push on top of the tabs and drawer, back returns)');
  lines.push('');
  lines.push('| Screen title | How to get there |');
  lines.push('| --- | --- |');
  Object.keys(navigation_map).forEach((route_name) => {
    const screen = navigation_map[route_name];
    if (screen.place !== 'drill' || !isForRole(route_name, role)) {
      return;
    }
    const ways = waysInto(route_name, role);
    lines.push('| ' + cell(screen.title) + ' | ' + cell(ways.join('; ') || 'not linked') + ' |');
  });
  return lines.join('\n');
}

// the signed-out screens and the demo, before any account exists
function signedOutSection() {
  const lines = [];
  lines.push('### Signed out');
  lines.push('');
  lines.push(
    'The app opens on **' + titleOf(initial_routes.signed_out) + '** when nobody is signed in.',
  );
  lines.push('');
  lines.push('| Screen title | How to get there |');
  lines.push('| --- | --- |');
  Object.keys(navigation_map).forEach((route_name) => {
    const screen = navigation_map[route_name];
    if (screen.place !== 'auth' || route_name === initial_routes.signed_out) {
      return;
    }
    const ways = [];
    Object.keys(navigation_map).forEach((from_name) => {
      if (navigation_map[from_name].place !== 'auth') {
        return;
      }
      navigation_map[from_name].edges.forEach((edge) => {
        if (edge.to === route_name) {
          ways.push(titleOf(from_name) + ' (' + edge.label + ')');
        }
      });
    });
    lines.push('| ' + cell(screen.title) + ' | ' + cell(ways.join('; ')) + ' |');
  });
  lines.push('');
  lines.push(
    'The demo: **Welcome to Rent Well** > **Try the Demo** > **Pick a Demo Role**, then **Demo as Landlord** or **Demo as Tenant**. The banner at the top switches sides or exits the demo.',
  );
  return lines.join('\n');
}

// which navigator a screen is registered on, from its place in the map
const navigator_names = {
  auth: 'Root stack',
  drill: 'Root stack',
  tab: 'Bottom tabs',
  drawer: 'Drawer',
};

// who can open a screen: signed out only, or signed in as a role (the demo side counts too)
function accessOf(screen) {
  if (screen.role === 'auth') {
    return 'No (signed out only)';
  }
  if (screen.role === 'shared') {
    return 'Yes, landlord or tenant';
  }
  return 'Yes, ' + role_names[screen.role].toLowerCase() + ' only';
}

// one table with every screen: navigator, params, and whether it needs a signed-in account
function allScreensSection() {
  const lines = [];
  lines.push('### Every screen');
  lines.push('');
  lines.push(
    'Every param is an id. "Needs sign in" means a real account or the matching demo side, signed out, only the first six can open.',
  );
  lines.push('');
  lines.push('| Screen title | Route | Navigator | Params | Needs sign in |');
  lines.push('| --- | --- | --- | --- | --- |');
  Object.keys(navigation_map).forEach((route_name) => {
    const screen = navigation_map[route_name];
    const params = screen.params.length
      ? screen.params.map((param) => '`' + param + '`').join(', ')
      : 'none';
    lines.push(
      '| ' +
        cell(screen.title) +
        ' | `' +
        route_name +
        '` | ' +
        navigator_names[screen.place] +
        ' | ' +
        params +
        ' | ' +
        accessOf(screen) +
        ' |',
    );
  });
  return lines.join('\n');
}

// the whole generated section
export function buildNavigationGuide() {
  const screen_count = Object.keys(navigation_map).length;
  return [
    '_Generated by `scripts/guideNavigation.js` from `navigation/navigationMap.js` (' +
      screen_count +
      ' screens). The full diagram is `docs/navigation/navigation-diagram.png`._',
    '',
    signedOutSection(),
    '',
    roleSection('owner'),
    '',
    roleSection('tenant'),
    '',
    allScreensSection(),
  ].join('\n');
}

if (process.argv.includes('--write')) {
  writeGuideBlock('navigation', buildNavigationGuide());
  console.log('Navigation Guide written to docs/sperry_project_guide.md');
} else if (process.argv[1] && process.argv[1].endsWith('guideNavigation.js')) {
  console.log(buildNavigationGuide());
}
