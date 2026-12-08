/**
 * @jest-environment node
 */
// Milestone 3 requirements check.
// I wrote one test per line of the Milestone 3 list so a red test points at exactly what is still missing.
// These read the project files (static checks), so they run fast and need no phone, no API, and no network.
// The real-device parts (the APK install, the physical phone, the recording) cannot be tested here and are listed in the checklist.
const fs = require('fs');
const path = require('path');
const { navigation_map } = require('../../navigation/navigationMap');

const ROOT = path.resolve(__dirname, '..', '..');
const SOURCE_DIRS = [
  'components',
  'constants',
  'data',
  'features',
  'navigation',
  'screens',
  'store',
  'util',
];

// reads a file under the project root as text, or '' when it is missing
function readText(relative_path) {
  const full = path.join(ROOT, relative_path);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

// every source file in the app that is not a test or a test helper
function listSourceFiles() {
  const found = ['App.js'];
  function walk(dir) {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const relative = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(relative);
      } else if (
        /\.js$/.test(entry.name) &&
        !/\.test\.js$/.test(entry.name) &&
        !/Harness\.js$/.test(entry.name)
      ) {
        found.push(relative);
      }
    }
  }
  SOURCE_DIRS.filter((dir) => fs.existsSync(path.join(ROOT, dir))).forEach(walk);
  return found;
}

const source_files = listSourceFiles();
const source_text = Object.fromEntries(source_files.map((file) => [file, readText(file)]));
const package_json = JSON.parse(readText('package.json'));
const app_json = JSON.parse(readText('app.json')).expo;
const eas_json = JSON.parse(readText('eas.json') || '{}');

// the distinct "METHOD /path" calls the data access code makes to the backend
function listDataOperations() {
  const ops = new Set();
  const pattern = /\bapi\.(get|post|put|patch|delete)\(\s*[`'"]([^`'"\n]+)/g;
  for (const file of source_files.filter((f) => /^util\//.test(f))) {
    for (const match of source_text[file].matchAll(pattern)) {
      ops.add(match[1].toUpperCase() + ' ' + match[2].replace(/\$\{[^}]*\}.*$/, ':id'));
    }
  }
  return [...ops];
}

describe('Part 1, requirement 1: at least six interlinked data-driven screens', () => {
  const built_screens = Object.entries(navigation_map).filter(
    ([, screen]) => screen.status === 'built',
  );
  const data_driven = built_screens.filter(([, screen]) =>
    /store\/|util\/data|util\/auth|useScreenData|Context/.test(readText(screen.file)),
  );

  test('there are at least six built screens that read from or write to the backend through my own data code', () => {
    expect(data_driven.length).toBeGreaterThanOrEqual(6);
  });

  test('no placeholder or stub screens are left', () => {
    const stubs = Object.entries(navigation_map)
      .filter(([, screen]) => screen.status === 'stub')
      .map(([name]) => name);
    expect(stubs).toEqual([]);
  });

  test('every screen file in the navigation map exists', () => {
    const missing = Object.values(navigation_map).filter(
      (screen) => !fs.existsSync(path.join(ROOT, screen.file)),
    );
    expect(missing.map((screen) => screen.file)).toEqual([]);
  });
});

describe('Part 1, requirement 2: at least eight distinct data operations', () => {
  const operations = listDataOperations();

  test('at least eight distinct backend operations exist', () => {
    expect(operations.length).toBeGreaterThanOrEqual(8);
  });

  test('reading, creating, updating, and deleting are all covered', () => {
    const verbs = new Set(operations.map((op) => op.split(' ')[0]));
    expect(verbs.has('GET')).toBe(true);
    expect(verbs.has('POST')).toBe(true);
    expect(verbs.has('PUT') || verbs.has('PATCH')).toBe(true);
    expect(verbs.has('DELETE')).toBe(true);
  });
});

describe('Part 1, requirement 3: React Navigation with at least two navigator types', () => {
  const app = source_text['App.js'];

  test('App.js uses a native stack together with a bottom tab or a drawer', () => {
    expect(/createNativeStackNavigator/.test(app)).toBe(true);
    expect(/createBottomTabNavigator|createDrawerNavigator/.test(app)).toBe(true);
  });

  test('screens pass parameters to each other', () => {
    const edges_with_params = Object.values(navigation_map)
      .flatMap((screen) => screen.edges || [])
      .filter((edge) => edge.param);
    expect(edges_with_params.length).toBeGreaterThan(0);
  });

  test('screen options set titles and header buttons', () => {
    const everything = Object.values(source_text).join('\n');
    expect(/headerRight/.test(everything)).toBe(true);
    expect(/setOptions|headerTitle|title:/.test(everything)).toBe(true);
  });
});

describe('Part 1, requirement 4: authentication with secure token storage', () => {
  test('there is a signup screen, a login screen, and screens only reachable once signed in', () => {
    expect(navigation_map.Login).toBeDefined();
    expect(navigation_map.RegisterOwner || navigation_map.RegisterTenant).toBeDefined();
    const protected_screens = Object.values(navigation_map).filter(
      (screen) => screen.role === 'owner' || screen.role === 'tenant',
    );
    expect(protected_screens.length).toBeGreaterThan(0);
  });

  test('the session token is kept in expo-secure-store', () => {
    expect(/expo-secure-store/.test(source_text['util/sessionStorage.js'] || '')).toBe(true);
  });
});

describe('Part 1, requirements 5 and 6: app-wide state and persistence across restarts', () => {
  test('the app uses the Context API for shared state', () => {
    const contexts = source_files.filter(
      (file) => /^store\//.test(file) && /createContext/.test(source_text[file]),
    );
    expect(contexts.length).toBeGreaterThanOrEqual(2);
    expect(/Provider/.test(source_text['App.js'])).toBe(true);
  });

  test('the signed-in session is restored when the app opens again', () => {
    expect(
      /restore|loadSession|getSession|readSession/i.test(source_text['store/AuthContext.js']),
    ).toBe(true);
  });
});

describe('Part 1, requirement 7: at least two native device capabilities', () => {
  const capabilities = {
    camera_and_photos: 'expo-image-picker',
    location: 'expo-location',
    maps: 'react-native-maps',
    haptics: 'expo-haptics',
    notifications: 'expo-notifications',
    biometrics: 'expo-local-authentication',
    calendar: 'expo-calendar',
  };
  const used = Object.entries(capabilities).filter(([, pkg]) =>
    source_files.some((file) => source_text[file].includes("'" + pkg + "'")),
  );

  test('at least two native capabilities are installed and used in the code', () => {
    expect(used.length).toBeGreaterThanOrEqual(2);
  });

  test('the camera, photo library, and location permission texts are set', () => {
    const plist = (app_json.ios && app_json.ios.infoPlist) || {};
    expect(plist.NSCameraUsageDescription).toBeTruthy();
    expect(plist.NSPhotoLibraryUsageDescription).toBeTruthy();
    expect(plist.NSLocationWhenInUseUsageDescription).toBeTruthy();
  });
});

describe('Part 1, requirement 8: at least one third-party API besides my own backend', () => {
  // hosts that are my own backend, the app stores, or payment and sign-in links, not a data API
  const not_third_party =
    /localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.|example\.com|expo\.dev|stripe\.com|apple\.com|google\.com|github\.com|w3\.org|reactnavigation\.org|reactnative\.dev|sentry\.io|schemas\./;
  const files_with_third_party = source_files.filter((file) => {
    const urls = source_text[file].match(/https?:\/\/[^\s'"`)]+/g) || [];
    return urls.some((url) => !not_third_party.test(url));
  });

  test('the code calls an outside API (a URL that is not my backend)', () => {
    expect(files_with_third_party).not.toEqual([]);
  });

  test('a screen actually uses it', () => {
    const modules = files_with_third_party.map((file) => path.basename(file, '.js'));
    const screens = source_files.filter((file) =>
      /features\/.*\/(screens|components)\//.test(file),
    );
    const used_by_screen = screens.some((file) =>
      modules.some((name) => new RegExp("from '[^']*" + name + "'").test(source_text[file])),
    );
    expect(used_by_screen).toBe(true);
  });
});

describe('Part 1, requirement 9: at least two libraries not covered in the course', () => {
  const candidates = [
    'expo-haptics',
    'expo-local-authentication',
    'expo-calendar',
    'expo-image-manipulator',
    'expo-notifications',
    'expo-sharing',
    'expo-document-picker',
    '@react-native-community/datetimepicker',
    'socket.io-client',
    'react-native-svg',
    'expo-clipboard',
    'react-native-maps',
    '@react-native-community/netinfo',
  ];
  test('at least two such libraries are installed and imported in the code', () => {
    const used = candidates.filter(
      (pkg) =>
        (package_json.dependencies || {})[pkg] &&
        source_files.some((file) => source_text[file].includes("'" + pkg + "'")),
    );
    expect(used.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Part 1, requirement 10: validation, error handling, and loading states', () => {
  test('forms have input validation helpers', () => {
    const validators = source_files.filter((file) => /valid/i.test(path.basename(file)));
    expect(validators.length).toBeGreaterThanOrEqual(1);
  });

  test('screens show loading and error states for network work', () => {
    const with_loading = source_files.filter(
      (file) =>
        /ActivityIndicator|isLoading|loading/.test(source_text[file]) && /features\//.test(file),
    );
    const with_error = source_files.filter(
      (file) => /error/i.test(source_text[file]) && /features\//.test(file),
    );
    expect(with_loading.length).toBeGreaterThanOrEqual(5);
    expect(with_error.length).toBeGreaterThanOrEqual(5);
  });
});

describe('Part 1, requirement 11: adaptive interface, both orientations', () => {
  test('the app is not locked to portrait', () => {
    expect(app_json.orientation).not.toBe('portrait');
    expect(app_json.orientation).not.toBe('landscape');
  });

  test('layouts react to the window size and use safe areas, keyboard avoidance, and platform styling', () => {
    const count = (pattern) =>
      source_files.filter((file) => pattern.test(source_text[file])).length;
    expect(count(/useWindowDimensions/)).toBeGreaterThanOrEqual(3);
    expect(count(/useSafeAreaInsets|SafeAreaView/)).toBeGreaterThanOrEqual(3);
    // device fixes: KeyboardAvoidingView was swapped for my own KeyboardAvoider (it didn't work on Android 15+)
    expect(count(/KeyboardAvoidingView|KeyboardAvoider/)).toBeGreaterThanOrEqual(3);
    expect(count(/Platform\.OS|Platform\.select/)).toBeGreaterThanOrEqual(3);
  });
});

describe('Part 1, notes: clean files and comments', () => {
  test('no leftover assignment files, build output, or stray screenshots at the project root', () => {
    const entries = fs.readdirSync(ROOT);
    const extras = entries.filter(
      (name) =>
        /^(dist|assignment|assignments)$/.test(name) ||
        /^ASSIGNMENT_.*\.md$/.test(name) ||
        /\.(png|jpe?g)$/i.test(name) ||
        /^Screenshot/.test(name),
    );
    expect(extras).toEqual([]);
  });

  test('every dependency in package.json is actually used', () => {
    const everything =
      Object.values(source_text).join('\n') +
      readText('app.json') +
      readText('app.config.js') +
      readText('jest.setup.js') +
      readText('index.js');
    // react-native-screens is never imported by my code, but the native stack needs it as a peer dependency,
    // so removing it would break navigation. It's the one package allowed here without an import
    const needed_by_other_packages = ['react-native-screens'];
    const unused = Object.keys(package_json.dependencies || {}).filter(
      (pkg) => !everything.includes(pkg) && !needed_by_other_packages.includes(pkg),
    );
    expect(unused).toEqual([]);
  });

  test('every component file is imported somewhere', () => {
    const component_files = source_files.filter((file) => /(^|\/)components\//.test(file));
    const all_text = Object.entries(source_text);
    const unused = component_files.filter((file) => {
      const base = path.basename(file, '.js');
      return !all_text.some(
        ([other, text]) => other !== file && new RegExp("['/]" + base + '[\'"]').test(text),
      );
    });
    expect(unused).toEqual([]);
  });

  test('functions have a comment above them describing their purpose (90 percent or more)', () => {
    let total = 0;
    const missing = [];
    for (const file of source_files) {
      const lines = source_text[file].split('\n');
      lines.forEach((line, index) => {
        // a function declaration at any depth, or a top-level arrow function like const name = (async) (...) =>
        const is_function = /^\s*(export\s+)?(default\s+)?(async\s+)?function\s+\w+/.test(line);
        const is_arrow = /^(export\s+)?const\s+\w+\s*=\s*(async\s+)?(\([^)]*\)|\w+)\s*=>/.test(
          line,
        );
        if (is_function || is_arrow) {
          total += 1;
          let before = index - 1;
          while (before >= 0 && lines[before].trim() === '') before -= 1;
          const above = before >= 0 ? lines[before].trim() : '';
          if (!/^(\/\/|\/\*|\*)|\*\/$/.test(above)) missing.push(file + ':' + (index + 1));
        }
      });
    }
    const covered = total === 0 ? 1 : (total - missing.length) / total;
    if (covered < 0.9)
      console.log(
        'functions with no comment above them (first 40):\n' + missing.slice(0, 40).join('\n'),
      );
    expect(covered).toBeGreaterThanOrEqual(0.9);
  });
});

describe('Part 2: build and distribution settings', () => {
  // these three stay red until I run the EAS steps myself (docs/RELEASE_STEPS.md), so each one says
  // exactly what's still a placeholder instead of a bare toMatch failure
  test('the EAS project id is set', () => {
    const id = app_json.extra && app_json.extra.eas && app_json.extra.eas.projectId;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id || '')) {
      throw new Error(
        'PLACEHOLDER: app.json expo.extra.eas.projectId is "' +
          id +
          '". Run `npx eas-cli@latest init` (docs/RELEASE_STEPS.md, step 2) to put the real project id in.',
      );
    }
  });

  test('the preview profile builds an Android APK', () => {
    const build_type =
      eas_json.build &&
      eas_json.build.preview &&
      eas_json.build.preview.android &&
      eas_json.build.preview.android.buildType;
    if (build_type !== 'apk') {
      throw new Error(
        'eas.json build.preview.android.buildType is "' + build_type + '", it should be "apk".',
      );
    }
  });

  test('the preview build points at a real https backend, not a placeholder', () => {
    const url =
      eas_json.build &&
      eas_json.build.preview &&
      eas_json.build.preview.env &&
      eas_json.build.preview.env.EXPO_PUBLIC_API_BASE_URL;
    if (!/^https:\/\//.test(url || '') || /REPLACE|CHANGE-ME|example\.com/i.test(url)) {
      throw new Error(
        'PLACEHOLDER: eas.json build.preview.env.EXPO_PUBLIC_API_BASE_URL is "' +
          url +
          '". Deploy rent-well-api and put its https address here (docs/RELEASE_STEPS.md, "Set the real API address").',
      );
    }
  });

  test('the app has an Android package name and an update channel', () => {
    expect(app_json.android && app_json.android.package).toBeTruthy();
    expect(eas_json.build.preview.channel).toBeTruthy();
  });
});

describe('Part 3: the project guide', () => {
  const guide_name = fs.existsSync(path.join(ROOT, 'docs'))
    ? fs
        .readdirSync(path.join(ROOT, 'docs'))
        .find((name) => /_project_guide\.(md|pdf|docx)$/i.test(name))
    : undefined;

  test('docs/lastname_project_guide exists', () => {
    expect(guide_name).toBeTruthy();
  });

  test('the guide has every required section and sample accounts for each role', () => {
    const text = guide_name && /\.md$/i.test(guide_name) ? readText('docs/' + guide_name) : '';
    for (const heading of [
      'App Access',
      'Application Summary',
      'Navigation Guide',
      'Data Operations',
      'User Credentials and Roles',
      'Project Requirements',
    ]) {
      expect(text).toContain(heading);
    }
    expect((text.match(/Sample User Account/g) || []).length).toBeGreaterThanOrEqual(2);
  });
});
