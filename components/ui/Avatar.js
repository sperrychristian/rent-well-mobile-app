import { useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { initialsFor } from './uiHelpers';
import { resolveFileUrl } from '../../util/uploads';
import { COLORS, SIZES, FONTS, BORDER } from '../../constants/theme';

// a circle with someone's initials, the same name always gets the same color
// props: name, size (default SIZES.avatar), style
// profile photos: uri (their photo's url, or a file on the phone in the demo) and onLoadError. with a uri the
// photo fills the circle. the server's urls run out after 5 minutes, so when one won't load I show the
// initials instead of a broken picture and call onLoadError once, which reloads that person's data for a
// fresh url. a new uri gets a fresh try
function Avatar(props) {
  const size = props.size || SIZES.avatar;
  const uri = resolveFileUrl(props.uri);
  // the url that failed, so the initials stay up for it and a new one still gets tried
  const [failed_uri, setFailedUri] = useState(null);
  const shows_photo = !!uri && uri !== failed_uri;

  // the photo didn't load (often an expired link), so it's the initials and a reload
  function onImageError() {
    setFailedUri(uri);
    if (props.onLoadError) {
      props.onLoadError();
    }
  }

  // the fintech pass: a soft tint with the initials in its darker color
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          // the Hearth pass: a hairline ring with ink initials, no color behind them
          borderWidth: BORDER.hairline,
          borderColor: COLORS.border_strong,
        },
        props.style,
      ]}
      // the name is read out by the row it sits in, so the circle itself stays quiet
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      testID={props.testID}
    >
      {shows_photo ? (
        <Image
          source={{ uri: uri }}
          style={[styles.photo, { borderRadius: size / 2 }]}
          onError={onImageError}
          testID={props.testID ? props.testID + '-photo' : 'avatar-photo'}
        />
      ) : (
        <Text
          style={[styles.initials, { fontSize: Math.round(size * 0.38), color: COLORS.text }]}
          allowFontScaling={false}
        >
          {initialsFor(props.name)}
        </Text>
      )}
    </View>
  );
}

export default Avatar;

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    fontFamily: FONTS.medium,
  },
  // the photo fills the inside of the ring
  photo: {
    width: '100%',
    height: '100%',
  },
});
