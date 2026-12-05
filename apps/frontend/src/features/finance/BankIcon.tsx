import { Box } from '@mui/material';

interface BankVisualMeta {
  slug: string;
  shortCode: string;
  bg: string;
  fg: string;
}

const BANK_META_LIST: Array<{ name: string; meta: BankVisualMeta }> = [
  {
    name: 'Commercial Bank of Ethiopia',
    meta: { slug: 'commercial-bank-of-ethiopia', shortCode: 'CBE', bg: '#6A1B9A', fg: '#FFFFFF' },
  },
  {
    name: 'Development Bank of Ethiopia',
    meta: { slug: 'development-bank-of-ethiopia', shortCode: 'DBE', bg: '#1B5E20', fg: '#FFFFFF' },
  },
  {
    name: 'Awash Bank',
    meta: { slug: 'awash-bank', shortCode: 'AW', bg: '#0D47A1', fg: '#FFFFFF' },
  },
  {
    name: 'Dashen Bank',
    meta: { slug: 'dashen-bank', shortCode: 'DB', bg: '#1A237E', fg: '#FFFFFF' },
  },
  {
    name: 'Bank of Abyssinia',
    meta: { slug: 'bank-of-abyssinia', shortCode: 'BOA', bg: '#E6A100', fg: '#1F1600' },
  },
  {
    name: 'Wegagen Bank',
    meta: { slug: 'wegagen-bank', shortCode: 'WB', bg: '#EF6C00', fg: '#FFFFFF' },
  },
  {
    name: 'Hibret Bank',
    meta: { slug: 'hibret-bank', shortCode: 'HB', bg: '#00838F', fg: '#FFFFFF' },
  },
  {
    name: 'Nib International Bank',
    meta: { slug: 'nib-international-bank', shortCode: 'NIB', bg: '#5D4037', fg: '#FFD54F' },
  },
  {
    name: 'Cooperative Bank of Oromia',
    meta: { slug: 'cooperative-bank-of-oromia', shortCode: 'COOP', bg: '#0091EA', fg: '#FFFFFF' },
  },
  {
    name: 'Lion International Bank',
    meta: { slug: 'lion-international-bank', shortCode: 'LIB', bg: '#8D6E63', fg: '#FFFFFF' },
  },
  {
    name: 'Oromia Bank',
    meta: { slug: 'oromia-bank', shortCode: 'OB', bg: '#0288D1', fg: '#FFFFFF' },
  },
  {
    name: 'Zemen Bank',
    meta: { slug: 'zemen-bank', shortCode: 'ZB', bg: '#B71C1C', fg: '#FFFFFF' },
  },
  {
    name: 'Bunna Bank',
    meta: { slug: 'bunna-bank', shortCode: 'BB', bg: '#4E342E', fg: '#FFFFFF' },
  },
  {
    name: 'Berhan Bank',
    meta: { slug: 'berhan-bank', shortCode: 'BrB', bg: '#00695C', fg: '#FFFFFF' },
  },
  {
    name: 'Abay Bank',
    meta: { slug: 'abay-bank', shortCode: 'AB', bg: '#0277BD', fg: '#FFFFFF' },
  },
  {
    name: 'Addis International Bank',
    meta: { slug: 'addis-international-bank', shortCode: 'AdIB', bg: '#283593', fg: '#FFFFFF' },
  },
  {
    name: 'Global Bank Ethiopia',
    meta: { slug: 'global-bank-ethiopia', shortCode: 'GBE', bg: '#C62828', fg: '#FFFFFF' },
  },
  {
    name: 'Enat Bank',
    meta: { slug: 'enat-bank', shortCode: 'EB', bg: '#2E7D32', fg: '#FFFFFF' },
  },
  {
    name: 'Amhara Bank',
    meta: { slug: 'amhara-bank', shortCode: 'ABK', bg: '#1565C0', fg: '#FFFFFF' },
  },
  {
    name: 'Ahadu Bank',
    meta: { slug: 'ahadu-bank', shortCode: 'AH', bg: '#AD1457', fg: '#FFFFFF' },
  },
  {
    name: 'Goh Betoch Bank',
    meta: { slug: 'goh-betoch-bank', shortCode: 'GB', bg: '#37474F', fg: '#FFFFFF' },
  },
  {
    name: 'Siinqee Bank',
    meta: { slug: 'siinqee-bank', shortCode: 'SB', bg: '#2E7D32', fg: '#FFFFFF' },
  },
  {
    name: 'Tsedey Bank',
    meta: { slug: 'tsedey-bank', shortCode: 'TSB', bg: '#00796B', fg: '#FFFFFF' },
  },
  {
    name: 'Tsehay Bank',
    meta: { slug: 'tsehay-bank', shortCode: 'THB', bg: '#F9A825', fg: '#1F1600' },
  },
  {
    name: 'Gadaa Bank',
    meta: { slug: 'gadaa-bank', shortCode: 'GD', bg: '#B71C1C', fg: '#FFFFFF' },
  },
  {
    name: 'Omo Bank',
    meta: { slug: 'omo-bank', shortCode: 'OM', bg: '#1976D2', fg: '#FFFFFF' },
  },
  {
    name: 'Sidama Bank',
    meta: { slug: 'sidama-bank', shortCode: 'SDB', bg: '#388E3C', fg: '#FFFFFF' },
  },
  {
    name: 'Siket Bank',
    meta: { slug: 'siket-bank', shortCode: 'SK', bg: '#5E35B1', fg: '#FFFFFF' },
  },
  {
    name: 'ZamZam Bank',
    meta: { slug: 'zamzam-bank', shortCode: 'ZZ', bg: '#00695C', fg: '#FFFFFF' },
  },
  {
    name: 'Hijra Bank',
    meta: { slug: 'hijra-bank', shortCode: 'HJ', bg: '#1B5E20', fg: '#FFFFFF' },
  },
  {
    name: 'Shabelle Bank',
    meta: { slug: 'shabelle-bank', shortCode: 'SHB', bg: '#0288D1', fg: '#FFFFFF' },
  },
  {
    name: 'Rammis Bank',
    meta: { slug: 'rammis-bank', shortCode: 'RB', bg: '#00897B', fg: '#FFFFFF' },
  },
  {
    name: 'Telebirr',
    meta: { slug: 'telebirr', shortCode: 'TB', bg: '#00A8E8', fg: '#FFFFFF' },
  },
  {
    name: 'CBE Birr',
    meta: { slug: 'cbe-birr', shortCode: 'CB', bg: '#6A1B9A', fg: '#FFFFFF' },
  },
];

const BANK_ALIASES: Record<string, string> = {
  'abyssinia bank': 'bank of abyssinia',
  'awash international bank': 'awash bank',
  'cooperative bank of oromia (coop)': 'cooperative bank of oromia',
  'coop bank': 'cooperative bank of oromia',
  'lion international bank (anbesa)': 'lion international bank',
  'anbesa bank': 'lion international bank',
  'oromia international bank': 'oromia bank',
  'united bank': 'hibret bank',
  'debub global bank': 'global bank ethiopia',
  'gadaa bank sc': 'gadaa bank',
  cbe: 'commercial bank of ethiopia',
  dbe: 'development bank of ethiopia',
  telebirr: 'telebirr',
  'cbe birr': 'cbe birr',
};

const BANK_META_BY_LOWER = new Map<string, BankVisualMeta>(
  BANK_META_LIST.map((entry) => [entry.name.toLowerCase(), entry.meta]),
);

const bundledLogos = import.meta.glob<string>('../../assets/banks/*.{svg,png}', {
  eager: true,
  import: 'default',
});

const LOGO_URL_BY_SLUG = new Map<string, string>(
  Object.entries(bundledLogos).map(([assetPath, url]) => {
    const fileName = assetPath.split('/').pop() ?? '';
    const slug = fileName.replace(/\.(svg|png)$/i, '');
    return [slug, url];
  }),
);

function resolveBankVisual(name: string): { meta: BankVisualMeta; logoUrl: string | null } {
  const normalized = name.trim().toLowerCase();
  const canonical = BANK_ALIASES[normalized] ?? normalized;
  const meta = BANK_META_BY_LOWER.get(canonical);
  if (meta) {
    return {
      meta,
      logoUrl: LOGO_URL_BY_SLUG.get(meta.slug) ?? null,
    };
  }
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && w.toLowerCase() !== 'of' && w.toLowerCase() !== 'bank');
  const initials =
    words.length >= 2
      ? words
          .slice(0, 3)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('')
      : name.trim().slice(0, 2).toUpperCase() || 'BK';

  return {
    meta: { slug: canonical, shortCode: initials, bg: '#334155', fg: '#FFFFFF' },
    logoUrl: null,
  };
}

interface BankIconProps {
  bankName: string;
  size?: number;
}

export function BankIcon({ bankName, size = 20 }: BankIconProps) {
  const { meta, logoUrl } = resolveBankVisual(bankName);

  if (logoUrl) {
    return (
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          width: size,
          height: size,
          borderRadius: 0.75,
          bgcolor: '#ffffff',
          border: '1px solid',
          borderColor: 'divider',
          p: '2px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
        }}
      >
        <Box
          component="img"
          src={logoUrl}
          alt=""
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </Box>
    );
  }

  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: 0.75,
        bgcolor: meta.bg,
        color: meta.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        fontSize: Math.max(8, Math.round(size * 0.42)),
        fontWeight: 800,
        letterSpacing: '-0.03em',
        lineHeight: 1,
        userSelect: 'none',
      }}
    >
      {meta.shortCode}
    </Box>
  );
}
