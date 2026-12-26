import type { StoreThemeTemplate } from '../types';

export interface StoreThemeOption {
  id: StoreThemeTemplate;
  name: string;
  subtitle: string;
  description: string;
  swatches: [string, string, string, string];
  previewBg: string;
  previewAccent: string;
  previewGold: string;
}

export const STORE_THEMES: StoreThemeOption[] = [
  {
    id: 'royal_atelier',
    name: 'Royal Atelier',
    subtitle: 'Signature Plum & Rani Rose',
    description: 'Arch-framed boutique layout crafted for home decor, gifting, and everyday luxury.',
    swatches: ['#220620', '#C2186A', '#E7BF71', '#FBF8F9'],
    previewBg: 'linear-gradient(145deg, #1E051C 0%, #3A0D37 100%)',
    previewAccent: '#C2186A',
    previewGold: '#E7BF71',
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Luxe',
    subtitle: 'Charcoal & Champagne Gold',
    description: 'Sharp editorial gallery lines tailored for electronics, watches, and modern accessories.',
    swatches: ['#101014', '#B88835', '#E2C17A', '#F6F5F2'],
    previewBg: 'linear-gradient(145deg, #0D0D10 0%, #24242B 100%)',
    previewAccent: '#B88835',
    previewGold: '#E2C17A',
  },
  {
    id: 'emerald_ivory',
    name: 'Emerald Heritage',
    subtitle: 'Deep Emerald & Saffron Gold',
    description: 'Serene botanical palette with sculpted soft corners for home usage and lifestyle collections.',
    swatches: ['#092620', '#136B56', '#E6B85C', '#F4F8F6'],
    previewBg: 'linear-gradient(145deg, #061D18 0%, #114438 100%)',
    previewAccent: '#136B56',
    previewGold: '#E6B85C',
  },
];

export function resolveThemeTemplate(raw?: string | null): StoreThemeTemplate {
  if (raw === 'obsidian_gold' || raw === 'emerald_ivory') return raw;
  return 'royal_atelier';
}

export function getThemeOption(id?: StoreThemeTemplate): StoreThemeOption {
  const safeId = resolveThemeTemplate(id);
  return STORE_THEMES.find((t) => t.id === safeId) || STORE_THEMES[0];
}
