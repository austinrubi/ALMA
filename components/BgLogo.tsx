import React from 'react';
import { Image } from 'react-native';

export function BgLogo() {
  return (
    <Image
      source={require('../assets/images/alma-logo-transparent.png')}
      style={{
        position: 'absolute',
        top: '25%',
        alignSelf: 'center',
        width: 500,
        height: 500,
        opacity: 0.06,
      }}
      resizeMode="contain"
      pointerEvents="none"
    />
  );
}
