// the app's config is app.json, this only adds what depends on .env or the EAS profile
// Phase 3: Google Sign-In's config plugin needs the iOS URL scheme, which is the iOS client id backwards
// (123-abc.apps.googleusercontent.com becomes com.googleusercontent.apps.123-abc). Without an id the plugin
// is left out, the build still works, and the Google button stays hidden (util/googleAuth.js)

function reversedClientId(ios_client_id) {
  const id = (ios_client_id || '').trim();
  if (!id.endsWith('.apps.googleusercontent.com')) {
    return null;
  }
  return 'com.googleusercontent.apps.' + id.replace('.apps.googleusercontent.com', '');
}

// Phase 6: the EAS project id is a placeholder in app.json until I run npx eas init (docs/release.md)
// a real id turns on over-the-air updates (expo-updates) at u.expo.dev, the placeholder leaves them off
function realProjectId(project_id) {
  const id = (project_id || '').trim();
  return id && !id.startsWith('REPLACE_') ? id : null;
}

module.exports = ({ config }) => {
  const scheme = reversedClientId(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const plugins = [...(config.plugins || [])];
  if (scheme) {
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]);
  }
  const extra = config.extra || {};
  const project_id = realProjectId(extra.eas ? extra.eas.projectId : null);
  const result = { ...config, plugins: plugins };
  if (project_id) {
    result.updates = { ...(config.updates || {}), url: 'https://u.expo.dev/' + project_id };
  }
  return result;
};

module.exports.reversedClientId = reversedClientId;
module.exports.realProjectId = realProjectId;
