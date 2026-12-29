import type { ReactNode } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

/**
 * CyberSid's own pictures: the Academy logo (the faceted graduation cap, picked Dec 2026)
 * and the profile pictures people choose after signing in. Drawn in code, so they stay sharp at any size.
 */
export function AcademyLogo({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="CyberSid Academy logo">
      <Defs>
        <LinearGradient id="acad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1F3A8A" />
          <Stop offset="1" stopColor="#0B1838" />
        </LinearGradient>
      </Defs>
      <Rect width={64} height={64} rx={16} fill="url(#acad)" />
      <Polygon points="18,31 46,31 46,42 32,49 18,42" fill="#22B8F0" />
      <Polygon points="32,31 46,31 46,42 32,49" fill="#1C9CCB" />
      <Polygon points="32,13 58,25 32,25" fill="#6A3FE0" />
      <Polygon points="32,13 6,25 32,25" fill="#8F6BF0" />
      <Polygon points="6,25 32,37 32,25" fill="#2563F5" />
      <Polygon points="58,25 32,37 32,25" fill="#1F55D8" />
      <Path d="M52 27.5v13" stroke="#F5B75F" strokeWidth={2.5} strokeLinecap="round" />
      <Polygon points="49,40 55,40 54,47 50,47" fill="#F5B75F" />
    </Svg>
  );
}

export const AVATARS: { id: string; name: string; bg: string; art: () => ReactNode }[] = [
  { id: 'operator', name: 'Operator', bg: '#2563F5', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#0A0F1F" /><Polygon points="26,46 36,58 46,46" fill="#22B8F0" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#E2A982" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#B9773E" /><Polygon points="18,28 22,10 36,4 50,10 54,28 48,24 24,24" fill="#1F3A8A" /><Rect x={21} y={26} width={30} height={8} rx={3} fill="#22B8F0" /></> },
  { id: 'ghost', name: 'Ghost', bg: '#0B1838', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#1F2737" /><Polygon points="26,46 36,58 46,46" fill="#AEB8CA" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#F3D7B6" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#E8C08F" /><Polygon points="14,46 16,18 36,2 56,18 58,46 50,30 22,30" fill="#2A3142" /><Rect x={21} y={27} width={30} height={4} rx={3} fill="#FF8A80" /></> },
  { id: 'analyst', name: 'Analyst', bg: '#6A3FE0', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#2A2248" /><Polygon points="26,46 36,58 46,46" fill="#C9BBFF" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#B9773E" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#8A5A3B" /><Polygon points="18,22 24,8 48,8 54,22 62,24 18,24" fill="#0A0F1F" /><Rect x={21} y={28} width={30} height={5} rx={3} fill="#C9BBFF" /></> },
  { id: 'guardian', name: 'Guardian', bg: '#22B8F0', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#1F3A8A" /><Polygon points="26,46 36,58 46,46" fill="#FFFFFF" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#E2A982" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#C48A63" /><Polygon points="18,28 22,10 36,4 50,10 54,28 48,24 24,24" fill="#0A0F1F" /><Rect x={21} y={26} width={30} height={8} rx={3} fill="#F5B75F" /></> },
  { id: 'hunter', name: 'Hunter', bg: '#B45309', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#3A2A12" /><Polygon points="26,46 36,58 46,46" fill="#F5C27A" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#F3D7B6" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#E2B48C" /><Polygon points="22,32 50,32 48,46 36,50 24,46" fill="#1F2737" /><Rect x={21} y={26} width={30} height={5} rx={3} fill="#0A0F1F" /></> },
  { id: 'phantom', name: 'Phantom', bg: '#1F55D8', art: () => <><Polygon points="0,72 8,52 26,46 46,46 64,52 72,72" fill="#0A0F1F" /><Polygon points="26,46 36,58 46,46" fill="#6A3FE0" /><Polygon points="22,30 26,18 46,16 50,30 46,44 36,48 26,44" fill="#C48A63" /><Polygon points="36,16 46,16 50,30 46,44 36,48" fill="#8A5A3B" /><Polygon points="14,46 16,18 36,2 56,18 58,46 50,30 22,30" fill="#111827" /><Rect x={21} y={27} width={30} height={4} rx={3} fill="#22B8F0" /></> },
  { id: 'wolf', name: 'Wolf', bg: '#1F3A8A', art: () => <><Polygon points="16,12 28,28 14,32" fill="#AEB8CA" /><Polygon points="56,12 44,28 58,32" fill="#8E98AC" /><Polygon points="18,18 25,28 17,30" fill="#5B6478" /><Polygon points="54,18 47,28 55,30" fill="#5B6478" /><Polygon points="14,32 26,24 36,26 36,62 20,48" fill="#D6DCE8" /><Polygon points="36,26 46,24 58,32 52,48 36,62" fill="#AEB8CA" /><Polygon points="32,26 40,26 36,40" fill="#6B7389" /><Polygon points="28,46 36,43 44,46 36,62" fill="#F5F7FC" /><Polygon points="33,51 39,51 36,55" fill="#0A0F1F" /><Polygon points="23,35 31,38 25,40" fill="#22B8F0" /><Polygon points="49,35 41,38 47,40" fill="#22B8F0" /></> },
  { id: 'owl', name: 'Owl', bg: '#6A3FE0', art: () => <><Polygon points="12,16 24,26 36,22 48,26 60,16 56,46 46,62 26,62 16,46" fill="#C9BBFF" /><Polygon points="36,22 48,26 60,16 56,46 46,62 36,62" fill="#A58BF5" /><Polygon points="26,54 36,48 46,54 40,62 32,62" fill="#7E5BEA" /><Circle cx={27} cy={36} r={9} fill="#FFFFFF" /><Circle cx={45} cy={36} r={9} fill="#FFFFFF" /><Circle cx={27} cy={36} r={6} fill="#F5B75F" /><Circle cx={45} cy={36} r={6} fill="#F5B75F" /><Circle cx={27} cy={36} r={3.5} fill="#0A0F1F" /><Circle cx={45} cy={36} r={3.5} fill="#0A0F1F" /><Polygon points="33,43 39,43 36,51" fill="#F5B75F" /></> },
  { id: 'fox', name: 'Fox', bg: '#22B8F0', art: () => <><Polygon points="15,8 29,26 13,30" fill="#E8752F" /><Polygon points="57,8 43,26 59,30" fill="#D9692A" /><Polygon points="17,14 25,25 16,27" fill="#0A0F1F" /><Polygon points="55,14 47,25 56,27" fill="#0A0F1F" /><Polygon points="13,30 28,24 36,28 36,60 21,44" fill="#F08A3C" /><Polygon points="36,28 44,24 59,30 51,44 36,60" fill="#D9692A" /><Polygon points="15,33 24,46 32,46" fill="#FFFFFF" /><Polygon points="57,33 48,46 40,46" fill="#F1F4F9" /><Polygon points="30,46 36,43 42,46 36,60" fill="#FFFFFF" /><Polygon points="33,55 39,55 36,59" fill="#0A0F1F" /><Polygon points="24,35 32,38 26,40" fill="#0A0F1F" /><Polygon points="48,35 40,38 46,40" fill="#0A0F1F" /></> },
  { id: 'hawk', name: 'Hawk', bg: '#0B1838', art: () => <><Polygon points="0,72 0,50 24,72" fill="#22B8F0" opacity={0.35} /><Polygon points="14,66 16,32 28,16 44,12 50,22 42,40 36,66" fill="#B45309" /><Polygon points="28,16 44,12 50,22 38,26" fill="#E8913F" /><Polygon points="16,32 28,16 26,44" fill="#8A3F06" /><Polygon points="38,26 50,22 58,30 46,38" fill="#FFFFFF" /><Polygon points="50,22 64,28 58,38 55,30" fill="#F5B75F" /><Polygon points="58,38 60,43 55,37" fill="#C78A2E" /><Circle cx={45} cy={26} r={4} fill="#F5B75F" /><Circle cx={45} cy={26} r={2.2} fill="#0A0F1F" /></> },
  { id: 'panther', name: 'Panther', bg: '#2A2248', art: () => <><Polygon points="15,14 25,28 13,31" fill="#1F2737" /><Polygon points="57,14 47,28 59,31" fill="#1F2737" /><Polygon points="13,31 24,22 36,22 36,62 18,48" fill="#2A3142" /><Polygon points="36,22 48,22 59,31 54,48 36,62" fill="#1F2737" /><Polygon points="30,24 42,24 36,36" fill="#3A4256" /><Polygon points="21,36 32,38 23,42" fill="#22B8F0" /><Polygon points="51,36 40,38 49,42" fill="#22B8F0" /><Polygon points="31,48 41,48 36,53" fill="#6A3FE0" /><Path d="M20 50l9-1M52 50l-9-1" stroke="#6B7389" strokeWidth={1.2} /></> },
  { id: 'sentinel', name: 'Sentinel', bg: '#2563F5', art: () => <><Polygon points="4,72 12,60 60,60 68,72" fill="#0A0F1F" /><Path d="M36 18V9" stroke="#D6DCE8" strokeWidth={3} /><Circle cx={36} cy={8} r={3.5} fill="#F5B75F" /><Polygon points="18,18 36,18 36,56 18,56 14,32" fill="#D6DCE8" /><Polygon points="36,18 54,18 58,32 54,56 36,56" fill="#AEB8CA" /><Polygon points="20,30 52,30 50,41 22,41" fill="#0A0F1F" /><Rect x={25} y={33.5} width={8} height={4} rx={1} fill="#22B8F0" /><Rect x={39} y={33.5} width={8} height={4} rx={1} fill="#22B8F0" /><Path d="M28 48h16M28 52h16" stroke="#6B7389" strokeWidth={2} /></> },
  { id: 'paladin', name: 'Paladin', bg: '#1F55D8', art: () => <><Polygon points="36,8 47,1 58,7 47,13" fill="#6A3FE0" /><Polygon points="18,64 16,30 24,14 36,8 36,64" fill="#D6DCE8" /><Polygon points="36,8 48,14 56,30 54,64 36,64" fill="#AEB8CA" /><Polygon points="19,32 53,32 51,37 21,37" fill="#0A0F1F" /><Polygon points="34,37 38,37 38,54 34,54" fill="#0A0F1F" /><Circle cx={27} cy={46} r={1.6} fill="#0A0F1F" /><Circle cx={27} cy={52} r={1.6} fill="#0A0F1F" /><Circle cx={45} cy={46} r={1.6} fill="#0A0F1F" /><Circle cx={45} cy={52} r={1.6} fill="#0A0F1F" /></> },
  { id: 'ronin', name: 'Ronin', bg: '#B42318', art: () => <><Polygon points="4,72 12,62 60,62 68,72" fill="#0A0F1F" /><Polygon points="25,21 14,3 31,16" fill="#F5B75F" /><Polygon points="47,21 58,3 41,16" fill="#F5B75F" /><Polygon points="18,34 24,18 36,13 48,18 54,34" fill="#1F2737" /><Circle cx={36} cy={20} r={3} fill="#F5B75F" /><Polygon points="6,35 36,27 66,35 57,39 15,39" fill="#0A0F1F" /><Polygon points="22,39 50,39 48,55 36,63 24,55" fill="#2A3142" /><Polygon points="25,43 33,45 26,47" fill="#FF8A80" /><Polygon points="47,43 39,45 46,47" fill="#FF8A80" /><Path d="M30 54h12M31 57h10" stroke="#AEB8CA" strokeWidth={1.4} /></> },
  { id: 'aegis', name: 'Aegis', bg: '#0B1838', art: () => <><Polygon points="36,9 36,62 18,42 15,18" fill="#2563F5" /><Polygon points="36,9 57,18 54,42 36,62" fill="#1F3A8A" /><Polygon points="36,9 15,18 36,24" fill="#22B8F0" opacity={0.6} /><Polygon points="40,19 28,39 36,39 32,54 46,32 38,32 43,19" fill="#FFFFFF" /></> },
];

/** Google's "G", for the sign-in button. */
export function GoogleG({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M21.6 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.2z" fill="#4285F4" />
      <Path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34A853" />
      <Path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1A10 10 0 0 0 2 12c0 1.6.4 3.2 1.1 4.6z" fill="#FBBC05" />
      <Path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z" fill="#EA4335" />
    </Svg>
  );
}

export function Avatar({ id, size = 48 }: { id: string; size?: number }) {
  const a = AVATARS.find((x) => x.id === id) ?? AVATARS[0];
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" accessibilityLabel={`${a.name} profile picture`}>
      <Rect width={72} height={72} rx={18} fill={a.bg} />
      {a.art()}
    </Svg>
  );
}
