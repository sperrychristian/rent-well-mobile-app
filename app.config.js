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

module.exports = ({ config }) => {
  const scheme = reversedClientId(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const plugins = [...(config.plugins || [])];
  if (scheme) {
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]);
  }
  return { ...config, plugins: plugins };
};

module.exports.reversedClientId = reversedClientId;
