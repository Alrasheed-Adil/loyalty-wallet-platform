/** Same palette as the web app (apps/web/app/globals.css), so both clients feel like one product. */
export const colors = {
  brand50: '#ecfdf8',
  brand100: '#d1faec',
  brand500: '#0f9f7a',
  brand600: '#0b8466',
  brand700: '#0a6a53',
  ink: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  background: '#f8fafc',
  surface: '#ffffff',
  danger: '#b91c1c',
  dangerBg: '#fef2f2',
  white: '#ffffff',
} as const;

export const tones = {
  warning: { bg: '#fef3c7', fg: '#92400e' },
  info: { bg: '#e0f2fe', fg: '#075985' },
  success: { bg: colors.brand100, fg: colors.brand700 },
  neutral: { bg: '#e2e8f0', fg: '#334155' },
  accent: { bg: '#ede9fe', fg: '#5b21b6' },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { md: 12, lg: 16, pill: 999 } as const;
