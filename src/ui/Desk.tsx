import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from './theme';

/** The dark felt desk under everything, with thread doodles stitched into it. */
export function Desk({ children }: { children: ReactNode }) {
  const { width: w, height: h } = useWindowDimensions();
  const loops = Array.from({ length: 5 }, (_, i) => `C${20 + i * 26} -14 ${44 + i * 26} -14 ${36 + i * 26} 8S${14 + i * 26} 20 ${30 + i * 26} 6`).join('');
  return (
    <View style={{ flex: 1, backgroundColor: C.desk }}>
      <Svg width={w} height={h} style={{ position: 'absolute' }} pointerEvents="none">
        <Path d={`M10 6${loops}`} transform={`translate(${w - 170} 70)`} stroke={C.deskLight} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M0 0C-30 -26 -20 -52 0 -34C20 -52 30 -26 0 0" transform={`translate(44 ${h * 0.55}) rotate(-14)`} stroke={C.deskLight} strokeWidth={2} fill="none" />
        <Path d="M0 0C-24 -20 -16 -42 0 -27C16 -42 24 -20 0 0" transform={`translate(${w - 40} ${h * 0.82}) rotate(18)`} stroke={C.deskLight} strokeWidth={2} fill="none" />
        {Array.from({ length: 40 }, (_, i) => <Circle key={i} cx={((i * 137) % 100) * (w / 100)} cy={((i * 71) % 100) * (h / 100)} r={1.1} fill={C.deskLight} />)}
      </Svg>
      {children}
    </View>
  );
}
