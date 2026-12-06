export interface ThemePalette {
  preset_id: string;
  name: string;
  brand_dark: string;
  brand_mid: string;
  brand_primary: string;
  brand_accent: string;
  bg_color: string;
  surface_color: string;
  border_color: string;
  text_color: string;
}

export const THEME_CACHE_KEY = 'gendlez_theme_v1';

export const POC_BRAND_IMAGES = [
  '/poc/fiber-brow.jpg',
  '/poc/skincare-wb.jpg',
  '/poc/restauracao-fios.jpg',
  '/poc/wb-studio-card.png',
];

export const DEFAULT_THEME_PALETTE: ThemePalette = {
  preset_id: 'gendlez-ameixa-ouro',
  name: 'Gendlez Ouro & Ameixa',
  brand_dark: '#2E1428',
  brand_mid: '#5C2A35',
  brand_primary: '#B87A56',
  brand_accent: '#8E5238',
  bg_color: '#FAF4EC',
  surface_color: '#FFFFFF',
  border_color: '#E8D8CA',
  text_color: '#24141D',
};

export const THEME_PRESETS: ThemePalette[] = [
  DEFAULT_THEME_PALETTE,
  {
    preset_id: 'rose-gold',
    name: 'Rosé Gold Elegance',
    brand_dark: '#2A151D',
    brand_mid: '#4A2331',
    brand_primary: '#C97B84',
    brand_accent: '#9E525D',
    bg_color: '#FDF7F8',
    surface_color: '#FFFFFF',
    border_color: '#F0D9DD',
    text_color: '#241419',
  },
  {
    preset_id: 'botanico-emerald',
    name: 'Botânico & Esmeralda',
    brand_dark: '#0F261F',
    brand_mid: '#183D32',
    brand_primary: '#1E7A5B',
    brand_accent: '#145841',
    bg_color: '#F4FAF7',
    surface_color: '#FFFFFF',
    border_color: '#D5E8DF',
    text_color: '#10241C',
  },
  {
    preset_id: 'nude-terracota',
    name: 'Nude & Terracota',
    brand_dark: '#291A14',
    brand_mid: '#422A20',
    brand_primary: '#B86B4B',
    brand_accent: '#8E4B30',
    bg_color: '#FCF7F4',
    surface_color: '#FFFFFF',
    border_color: '#EBD9CE',
    text_color: '#241712',
  },
  {
    preset_id: 'lavanda-ameixa',
    name: 'Lavanda & Ameixa',
    brand_dark: '#23162E',
    brand_mid: '#3B234D',
    brand_primary: '#8B5CF6',
    brand_accent: '#6D28D9',
    bg_color: '#FAF7FD',
    surface_color: '#FFFFFF',
    border_color: '#E7DCF5',
    text_color: '#1E1528',
  },
  {
    preset_id: 'safira-perola',
    name: 'Safira & Pérola',
    brand_dark: '#0E1842',
    brand_mid: '#1A2B66',
    brand_primary: '#1F4AB8',
    brand_accent: '#2552C4',
    bg_color: '#F3F6FA',
    surface_color: '#FFFFFF',
    border_color: '#E5EAF2',
    text_color: '#111827',
  },
  {
    preset_id: 'bordeaux-marfim',
    name: 'Vinho Bordeaux & Marfim',
    brand_dark: '#2D1018',
    brand_mid: '#4F1B29',
    brand_primary: '#9F2B48',
    brand_accent: '#7A1C33',
    bg_color: '#FDF8F9',
    surface_color: '#FFFFFF',
    border_color: '#EED6DC',
    text_color: '#241016',
  },
  {
    preset_id: 'grafite-prata',
    name: 'Grafite Minimal & Prata',
    brand_dark: '#18181B',
    brand_mid: '#27272A',
    brand_primary: '#52525B',
    brand_accent: '#3F3F46',
    bg_color: '#F8FAFC',
    surface_color: '#FFFFFF',
    border_color: '#E2E8F0',
    text_color: '#0F172A',
  },
  {
    preset_id: 'noturno-ouro',
    name: 'Modo Noturno · Ônix & Ouro',
    brand_dark: '#09090B',
    brand_mid: '#18181B',
    brand_primary: '#D4A359',
    brand_accent: '#B8863B',
    bg_color: '#0F1115',
    surface_color: '#181B22',
    border_color: '#2A2F3A',
    text_color: '#F4F4F5',
  },
  {
    preset_id: 'noturno-safira',
    name: 'Modo Noturno · Meia-Noite & Safira',
    brand_dark: '#070B19',
    brand_mid: '#0F172A',
    brand_primary: '#3B82F6',
    brand_accent: '#2563EB',
    bg_color: '#0B1120',
    surface_color: '#131C31',
    border_color: '#24324D',
    text_color: '#F1F5F9',
  },
  {
    preset_id: 'noturno-esmeralda',
    name: 'Modo Noturno · Floresta & Esmeralda',
    brand_dark: '#051410',
    brand_mid: '#0A241D',
    brand_primary: '#10B981',
    brand_accent: '#059669',
    bg_color: '#071712',
    surface_color: '#0F261F',
    border_color: '#1E4237',
    text_color: '#ECFDF5',
  },
  {
    preset_id: 'noturno-ameixa',
    name: 'Modo Noturno · Ameixa & Rosé',
    brand_dark: '#140914',
    brand_mid: '#251226',
    brand_primary: '#E8799B',
    brand_accent: '#C95A7D',
    bg_color: '#120A14',
    surface_color: '#1F1322',
    border_color: '#38223D',
    text_color: '#FDF2F8',
  },
  {
    preset_id: 'champagne-bronze',
    name: 'Champagne & Bronze',
    brand_dark: '#2D2118',
    brand_mid: '#473426',
    brand_primary: '#B07D4F',
    brand_accent: '#8A5E36',
    bg_color: '#FAF6F0',
    surface_color: '#FFFFFF',
    border_color: '#EAE0D2',
    text_color: '#231A13',
  },
  {
    preset_id: 'coral-marfim',
    name: 'Coral Suave & Marfim',
    brand_dark: '#331817',
    brand_mid: '#522725',
    brand_primary: '#E06D5E',
    brand_accent: '#BF4E40',
    bg_color: '#FFF8F6',
    surface_color: '#FFFFFF',
    border_color: '#F5DDD9',
    text_color: '#291514',
  },
  {
    preset_id: 'oliva-linho',
    name: 'Oliva & Linho Natural',
    brand_dark: '#1E2618',
    brand_mid: '#313D27',
    brand_primary: '#6B8043',
    brand_accent: '#516330',
    bg_color: '#F7F9F4',
    surface_color: '#FFFFFF',
    border_color: '#DFE6D5',
    text_color: '#1B2216',
  },
  {
    preset_id: 'oceano-areia',
    name: 'Oceano & Areia',
    brand_dark: '#0C2431',
    brand_mid: '#153B4F',
    brand_primary: '#0284C7',
    brand_accent: '#0369A1',
    bg_color: '#F4F9FC',
    surface_color: '#FFFFFF',
    border_color: '#D5E7F2',
    text_color: '#0F222E',
  },
  {
    preset_id: 'cacau-caramelo',
    name: 'Cacau & Caramelo',
    brand_dark: '#26160E',
    brand_mid: '#3F2518',
    brand_primary: '#C27838',
    brand_accent: '#9A5B24',
    bg_color: '#FBF7F3',
    surface_color: '#FFFFFF',
    border_color: '#EADCD0',
    text_color: '#24160F',
  },
  {
    preset_id: 'jade-perola',
    name: 'Jade & Pérola',
    brand_dark: '#0D2926',
    brand_mid: '#16423D',
    brand_primary: '#0D9488',
    brand_accent: '#0F766E',
    bg_color: '#F3FAF9',
    surface_color: '#FFFFFF',
    border_color: '#D2EAE7',
    text_color: '#102624',
  },
  {
    preset_id: 'indigo-gelo',
    name: 'Índigo & Gelo',
    brand_dark: '#181A3D',
    brand_mid: '#262A5E',
    brand_primary: '#4F46E5',
    brand_accent: '#4338CA',
    bg_color: '#F5F6FC',
    surface_color: '#FFFFFF',
    border_color: '#DDE0F5',
    text_color: '#161836',
  },
  {
    preset_id: 'pessego-espresso',
    name: 'Pêssego & Espresso',
    brand_dark: '#2B1B17',
    brand_mid: '#442C26',
    brand_primary: '#D9826C',
    brand_accent: '#B5624D',
    bg_color: '#FCF7F5',
    surface_color: '#FFFFFF',
    border_color: '#F0DDD7',
    text_color: '#261815',
  },
  {
    preset_id: 'turquesa-ardosia',
    name: 'Turquesa & Ardósia',
    brand_dark: '#0F2229',
    brand_mid: '#193742',
    brand_primary: '#06B6D4',
    brand_accent: '#0891B2',
    bg_color: '#F3FAFC',
    surface_color: '#FFFFFF',
    border_color: '#D3EBF0',
    text_color: '#0F2026',
  },
  {
    preset_id: 'orquidea-neve',
    name: 'Orquídea & Neve',
    brand_dark: '#2B1229',
    brand_mid: '#471F44',
    brand_primary: '#C026D3',
    brand_accent: '#A21CAF',
    bg_color: '#FCF5FD',
    surface_color: '#FFFFFF',
    border_color: '#EED6F2',
    text_color: '#261024',
  },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(197, 155, 95, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemePalette(palette?: ThemePalette | null): ThemePalette {
  const p = { ...DEFAULT_THEME_PALETTE, ...(palette || {}) };
  if (typeof document !== 'undefined') {
    const root = document.documentElement.style;
    root.setProperty('--brand-dark', p.brand_dark);
    root.setProperty('--brand-mid', p.brand_mid);
    root.setProperty('--brand-primary', p.brand_primary);
    root.setProperty('--brand-accent', p.brand_accent);
    root.setProperty('--brand-soft', hexToRgba(p.brand_primary, 0.14));
    root.setProperty('--brand-soft-border', hexToRgba(p.brand_primary, 0.35));
    root.setProperty(
      '--header-grad',
      `linear-gradient(145deg, ${p.brand_dark} 0%, ${p.brand_mid} 54%, ${p.brand_accent} 100%)`
    );
    root.setProperty('--bg', p.bg_color);
    root.setProperty('--desktop-bg', hexToRgba(p.brand_dark, 0.08));
    root.setProperty('--surface', p.surface_color);
    root.setProperty('--border', p.border_color);
    root.setProperty('--text', p.text_color);

    const isDark = p.preset_id.startsWith('noturno-') || p.bg_color.toLowerCase().startsWith('#0') || p.bg_color.toLowerCase().startsWith('#1');
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', p.brand_dark);
    }
  }

  try {
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
  return p;
}

export function loadCachedTheme(): ThemePalette {
  try {
    const raw = localStorage.getItem(THEME_CACHE_KEY);
    if (raw) return { ...DEFAULT_THEME_PALETTE, ...(JSON.parse(raw) as Partial<ThemePalette>) };
  } catch {
    // ignore
  }
  return DEFAULT_THEME_PALETTE;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function extractPaletteFromImage(imageSrc: string, label = 'Paleta da Marca'): Promise<ThemePalette> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas indisponível.'));
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      let darkSum = [0, 0, 0, 0];
      let accentSum = [0, 0, 0, 0];
      let lightSum = [0, 0, 0, 0];

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a < 128) continue;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = max === 0 ? 0 : (max - min) / max;

        if (lum < 75) {
          darkSum[0] += r;
          darkSum[1] += g;
          darkSum[2] += b;
          darkSum[3]++;
        } else if (lum > 200) {
          lightSum[0] += r;
          lightSum[1] += g;
          lightSum[2] += b;
          lightSum[3]++;
        } else if (sat > 0.18 || (lum >= 85 && lum <= 195)) {
          const weight = sat > 0.25 ? 2 : 1;
          accentSum[0] += r * weight;
          accentSum[1] += g * weight;
          accentSum[2] += b * weight;
          accentSum[3] += weight;
        }
      }

      const brandDark =
        darkSum[3] > 0
          ? rgbToHex(darkSum[0] / darkSum[3], darkSum[1] / darkSum[3], darkSum[2] / darkSum[3])
          : '#14110F';
      const primaryRgb =
        accentSum[3] > 0
          ? [accentSum[0] / accentSum[3], accentSum[1] / accentSum[3], accentSum[2] / accentSum[3]]
          : [197, 155, 95];
      const brandPrimary = rgbToHex(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      const brandAccent = rgbToHex(primaryRgb[0] * 0.78, primaryRgb[1] * 0.78, primaryRgb[2] * 0.78);
      const brandMid = rgbToHex(
        (parseInt(brandDark.slice(1, 3), 16) + primaryRgb[0] * 0.35) / 1.35,
        (parseInt(brandDark.slice(3, 5), 16) + primaryRgb[1] * 0.35) / 1.35,
        (parseInt(brandDark.slice(5, 7), 16) + primaryRgb[2] * 0.35) / 1.35
      );
      const bgColor =
        lightSum[3] > 0
          ? rgbToHex(
              Math.min(252, lightSum[0] / lightSum[3] * 0.3 + 250 * 0.7),
              Math.min(249, lightSum[1] / lightSum[3] * 0.3 + 247 * 0.7),
              Math.min(246, lightSum[2] / lightSum[3] * 0.3 + 242 * 0.7)
            )
          : '#FBF7F0';

      resolve({
        preset_id: `custom-${Date.now()}`,
        name: label,
        brand_dark: brandDark,
        brand_mid: brandMid,
        brand_primary: brandPrimary,
        brand_accent: brandAccent,
        bg_color: bgColor,
        surface_color: '#FFFFFF',
        border_color: hexToRgba(brandPrimary, 0.28).startsWith('rgba') ? '#E6D8C5' : '#E5E7EB',
        text_color: '#1C1814',
      });
    };
    img.onerror = () => reject(new Error('Não foi possível ler as cores da imagem.'));
    img.src = imageSrc;
  });
}
