import React from 'react';
import Svg, {
  Rect,
  Circle,
  Path,
  Polygon,
  Ellipse,
  G,
} from 'react-native-svg';

export const IsometricCitySvg: React.FC<{ width?: number; height?: number }> = ({
  width = 280,
  height = 180,
}) => (
  <Svg width={width} height={height} viewBox="0 0 280 180">
    {/* Subtle stars / accents */}
    <Circle cx="32" cy="30" r="3" fill="#FBBF24" />
    <Circle cx="246" cy="36" r="3.5" fill="#FBBF24" />
    <Circle cx="72" cy="48" r="2" fill="#E2E8F0" />

    {/* Base ground & dashed mint geofence */}
    <Ellipse cx="140" cy="144" rx="115" ry="26" fill="#1E1B4B" />
    <Ellipse
      cx="140"
      cy="142"
      rx="92"
      ry="20"
      fill="none"
      stroke="#34D399"
      strokeWidth="2"
      strokeDasharray="6 5"
    />

    {/* Left Indigo Building */}
    <G>
      <Polygon points="52,78 76,66 100,78 76,90" fill="#818CF8" />
      <Polygon points="52,78 76,90 76,136 52,124" fill="#4338CA" />
      <Polygon points="76,90 100,78 100,124 76,136" fill="#6366F1" />
      <Rect x="58" y="92" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="67" y="96" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="58" y="106" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="67" y="110" width="5" height="6" rx="1" fill="#FDE68A" />
    </G>

    {/* Right Pink Building */}
    <G>
      <Polygon points="184,70 210,58 236,70 210,82" fill="#F472B6" />
      <Polygon points="184,70 210,82 210,136 184,124" fill="#DB2777" />
      <Polygon points="210,82 236,70 236,124 210,136" fill="#EC4899" />
      <Rect x="190" y="86" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="199" y="90" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="190" y="100" width="5" height="6" rx="1" fill="#FDE68A" />
      <Rect x="199" y="104" width="5" height="6" rx="1" fill="#FDE68A" />
    </G>

    {/* Center Mint Tower */}
    <G>
      <Polygon points="110,56 140,42 170,56 140,70" fill="#6EE7B7" />
      <Polygon points="110,56 140,70 140,144 110,130" fill="#059669" />
      <Polygon points="140,70 170,56 170,130 140,144" fill="#10B981" />
      <Rect x="118" y="74" width="6" height="7" rx="1" fill="#FDE68A" />
      <Rect x="128" y="79" width="6" height="7" rx="1" fill="#FDE68A" />
      <Rect x="118" y="90" width="6" height="7" rx="1" fill="#FDE68A" />
      <Rect x="128" y="95" width="6" height="7" rx="1" fill="#FDE68A" />
      <Rect x="118" y="106" width="6" height="7" rx="1" fill="#FDE68A" />
      <Rect x="128" y="111" width="6" height="7" rx="1" fill="#FDE68A" />
    </G>

    {/* Trees */}
    <Circle cx="86" cy="138" r="7" fill="#34D399" />
    <Rect x="85" y="143" width="2" height="7" fill="#92400E" />
    <Circle cx="192" cy="142" r="6" fill="#34D399" />
    <Rect x="191" y="146" width="2" height="6" fill="#92400E" />

    {/* Amber Location Pin */}
    <Path
      d="M140 8 C129 8 121 16 121 26 C121 38 140 52 140 52 C140 52 159 38 159 26 C159 16 151 8 140 8 Z"
      fill="#FBBF24"
    />
    <Circle cx="140" cy="25" r="7" fill="#14123A" />
  </Svg>
);

export const AvatarSvg: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48">
    <Circle cx="24" cy="24" r="24" fill="#FDE68A" />
    <Path d="M10 43 C12 33 36 33 38 43 Z" fill="#4338CA" />
    <Circle cx="24" cy="21" r="9.5" fill="#F5C29B" />
    <Path d="M14.5 19 C14.5 12 33.5 12 33.5 19 C30 16 18 16 14.5 19 Z" fill="#3B2314" />
    <Circle cx="20.5" cy="21" r="1.3" fill="#1E293B" />
    <Circle cx="27.5" cy="21" r="1.3" fill="#1E293B" />
    <Path d="M21 25 Q24 27.5 27 25" stroke="#1E293B" strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </Svg>
);

export const ModeIllustrationSvg: React.FC<{ mode: 'OFFICE' | 'FIELD' | 'REMOTE' }> = ({ mode }) => {
  if (mode === 'OFFICE') {
    return (
      <Svg width={34} height={34} viewBox="0 0 36 36">
        <Rect x="7" y="8" width="13" height="22" rx="2" fill="#4338CA" />
        <Rect x="20" y="13" width="9" height="17" rx="2" fill="#34D399" />
        <Rect x="10" y="12" width="3" height="3" fill="#E0E7FF" />
        <Rect x="14.5" y="12" width="3" height="3" fill="#E0E7FF" />
        <Rect x="10" y="17" width="3" height="3" fill="#E0E7FF" />
        <Rect x="14.5" y="17" width="3" height="3" fill="#E0E7FF" />
      </Svg>
    );
  }
  if (mode === 'FIELD') {
    return (
      <Svg width={34} height={34} viewBox="0 0 36 36">
        <Polygon points="5,11 13,8 23,11 31,8 31,26 23,29 13,26 5,29" fill="#A7F3D0" />
        <Polygon points="13,8 23,11 23,29 13,26" fill="#6EE7B7" />
        <Path
          d="M18 7 C14.5 7 12 9.5 12 13 C12 17.5 18 23 18 23 C18 23 24 17.5 24 13 C24 9.5 21.5 7 18 7 Z"
          fill="#F43F5E"
        />
        <Circle cx="18" cy="13" r="2.3" fill="#FFF" />
      </Svg>
    );
  }
  return (
    <Svg width={34} height={34} viewBox="0 0 36 36">
      <Polygon points="18,6 5,17 31,17" fill="#F59E0B" />
      <Rect x="9" y="17" width="18" height="13" rx="2" fill="#FDE68A" />
      <Rect x="15" y="21" width="6" height="9" rx="1" fill="#312E81" />
    </Svg>
  );
};
