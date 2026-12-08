export type RealmId = 'nectar' | 'candy' | 'hyperdrive' | 'garden' | 'orbital';

export type PaletteId = 'neonCandy' | 'acidSunset' | 'cyberMint' | 'liquidGold' | 'ultraviolet';

export interface PaletteConfig {
  id: PaletteId;
  name: string;
  swatch: [string, string, string];
  primary: string;
  secondary: string;
  accent: string;
  bgDark: string;
  bgMid: string;
  fog: string;
}

export interface RealmMeta {
  id: RealmId;
  index: number;
  name: string;
  shortName: string;
  tagline: string;
  hint: string;
  icon: string;
  defaultPalette: PaletteId;
  /** Musical pentatonic/lydian scale frequencies in Hz (2 octaves) */
  scale: number[];
  /** Warm drone root + fifth + ninth Hz */
  droneNotes: number[];
}

export interface SensorySettings {
  bloomStrength: number;
  speed: number;
  chromaticAmount: number;
  intensity: number;
  autoPilot: boolean;
  muted: boolean;
  palette: PaletteId;
}

export interface AudioMetrics {
  bass: number;
  mid: number;
  high: number;
  energy: number;
  bins: Uint8Array;
}

export interface InteractionEvent {
  type: 'pop' | 'burst' | 'chime' | 'ripple' | 'warp';
  label: string;
  points: number;
  screenX: number;
  screenY: number;
  color: string;
}

export const PALETTES: Record<PaletteId, PaletteConfig> = {
  neonCandy: {
    id: 'neonCandy',
    name: 'Neon Candy',
    swatch: ['#ff2a85', '#00f5d4', '#ffd166'],
    primary: '#ff2a85',
    secondary: '#00f5d4',
    accent: '#ffd166',
    bgDark: '#0b0318',
    bgMid: '#240846',
    fog: '#120526',
  },
  acidSunset: {
    id: 'acidSunset',
    name: 'Acid Sunset',
    swatch: ['#ff5e3a', '#ff2e97', '#ffe600'],
    primary: '#ff5e3a',
    secondary: '#ff2e97',
    accent: '#ffe600',
    bgDark: '#160412',
    bgMid: '#3a0a2a',
    fog: '#1e0619',
  },
  cyberMint: {
    id: 'cyberMint',
    name: 'Cyber Mint',
    swatch: ['#00ffaa', '#00b4ff', '#d946ef'],
    primary: '#00ffaa',
    secondary: '#00b4ff',
    accent: '#f0abfc',
    bgDark: '#03131a',
    bgMid: '#072a3a',
    fog: '#041922',
  },
  liquidGold: {
    id: 'liquidGold',
    name: 'Liquid Gold',
    swatch: ['#ffbe0b', '#ff006e', '#8338ec'],
    primary: '#ffbe0b',
    secondary: '#ff006e',
    accent: '#a855f7',
    bgDark: '#120905',
    bgMid: '#2e1612',
    fog: '#170c08',
  },
  ultraviolet: {
    id: 'ultraviolet',
    name: 'Ultraviolet',
    swatch: ['#9d4edd', '#00f5ff', '#ff70a6'],
    primary: '#a855f7',
    secondary: '#00f5ff',
    accent: '#ff70a6',
    bgDark: '#060318',
    bgMid: '#1a0a4a',
    fog: '#0a0522',
  },
};

export const REALMS: RealmMeta[] = [
  {
    id: 'nectar',
    index: 0,
    name: 'Chromatic Nectar',
    shortName: 'Nectar',
    tagline: 'Hyper-Liquid Iridescent Core',
    hint: 'Sweep to sculpt • Click to pulse • Hold to supercharge',
    icon: '✦',
    defaultPalette: 'neonCandy',
    // C Major Lydian dreamy euphoric scale
    scale: [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 987.77, 1046.5],
    droneNotes: [65.41, 98.0, 164.81, 246.94],
  },
  {
    id: 'candy',
    index: 1,
    name: 'Neon Candy Cascade',
    shortName: 'Candy',
    tagline: 'Zero-G Tactile Popper Playground',
    hint: 'Swirl cursor magnetically • Click candies to pop & chain combos',
    icon: '◉',
    defaultPalette: 'acidSunset',
    // F Major Pentatonic bubbly playful scale
    scale: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91],
    droneNotes: [87.31, 130.81, 220.0, 261.63],
  },
  {
    id: 'hyperdrive',
    index: 2,
    name: 'Hyperdrive Prism',
    shortName: 'Hyperdrive',
    tagline: 'Audio-Reactive Kaleidoscope Tunnel',
    hint: 'Steer the tunnel • Click for shockwave • Hold SPACE / Click for WARP',
    icon: '❖',
    defaultPalette: 'ultraviolet',
    // A Minor / Dorian synthwave soaring scale
    scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
    droneNotes: [55.0, 110.0, 164.81, 261.63],
  },
  {
    id: 'garden',
    index: 3,
    name: 'Synesthesia Garden',
    shortName: 'Garden',
    tagline: 'Bioluminescent Jellyfish Sanctuary',
    hint: 'Click anywhere to send neon ripples & luminous spores',
    icon: '❀',
    defaultPalette: 'cyberMint',
    // D Major 9th serene glowing harp scale
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99, 880.0, 1108.73, 1174.66],
    droneNotes: [73.42, 110.0, 185.0, 277.18],
  },
  {
    id: 'orbital',
    index: 4,
    name: 'Orbital Symphony',
    shortName: 'Orbital',
    tagline: 'Gravitational Crystal Music Box',
    hint: 'Click to launch energy comets that chime crystal monoliths',
    icon: '✧',
    defaultPalette: 'liquidGold',
    // Eb Major Pentatonic celestial bell scale
    scale: [311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46, 783.99, 932.33, 1046.5, 1244.51],
    droneNotes: [77.78, 116.54, 196.0, 261.63],
  },
];
