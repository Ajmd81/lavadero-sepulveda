/**
 * Colores corporativos de la web (src/main/resources/static/css/styles.css), con los papeles de Material 3:
 * azul #0099FF y azul ozono #0284C7, celeste #E0F2FE, fondo #F8FAFC, bordes #E2E8F0 y esmeralda #10B981.
 * Donde lleva texto encima se usa un tono más oscuro de la misma familia (azul #0369A1, esmeralda #047857)
 * para que se lea bien al sol (contraste de 4,5:1 o más). En oscuro, los mismos tonos aclarados sobre azul noche.
 * `cta` es el botón principal (Reservar), en esmeralda como los botones de la web.
 * El terciario ámbar es solo para lo que pide una acción del cliente (el Bizum pendiente).
 */

export interface Colores {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  cta: string;
  onCta: string;
}

export const claro: Colores = {
  primary: '#0369A1',
  onPrimary: '#FFFFFF',
  primaryContainer: '#BAE6FD',
  onPrimaryContainer: '#0C4A6E',
  secondary: '#475569',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#E0F2FE',
  onSecondaryContainer: '#0C4A6E',
  tertiary: '#7C5800',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFDEA6',
  onTertiaryContainer: '#271900',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#410002',
  background: '#F8FAFC',
  onBackground: '#0F172A',
  surface: '#F8FAFC',
  onSurface: '#0F172A',
  surfaceVariant: '#E2E8F0',
  onSurfaceVariant: '#475569',
  outline: '#64748B',
  outlineVariant: '#E2E8F0',
  surfaceDim: '#DCE3EB',
  surfaceBright: '#F8FAFC',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#FFFFFF',
  surfaceContainer: '#F1F5F9',
  surfaceContainerHigh: '#E8EEF4',
  surfaceContainerHighest: '#E2E8F0',
  cta: '#047857',
  onCta: '#FFFFFF',
};

export const oscuro: Colores = {
  primary: '#38BDF8',
  onPrimary: '#082F49',
  primaryContainer: '#075985',
  onPrimaryContainer: '#E0F2FE',
  secondary: '#94A3B8',
  onSecondary: '#1E293B',
  secondaryContainer: '#0C4A6E',
  onSecondaryContainer: '#E0F2FE',
  tertiary: '#F5BD48',
  onTertiary: '#412D00',
  tertiaryContainer: '#5E4200',
  onTertiaryContainer: '#FFDEA6',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  background: '#0F172A',
  onBackground: '#F1F5F9',
  surface: '#0F172A',
  onSurface: '#F1F5F9',
  surfaceVariant: '#334155',
  onSurfaceVariant: '#CBD5E1',
  outline: '#94A3B8',
  outlineVariant: '#334155',
  surfaceDim: '#0F172A',
  surfaceBright: '#334155',
  surfaceContainerLowest: '#020617',
  surfaceContainerLow: '#172033',
  surfaceContainer: '#1E293B',
  surfaceContainerHigh: '#273449',
  surfaceContainerHighest: '#334155',
  cta: '#34D399',
  onCta: '#022C22',
};
