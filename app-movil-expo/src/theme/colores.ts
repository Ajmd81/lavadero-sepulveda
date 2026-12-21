/**
 * Paleta Material 3 a partir del azul de la marca (#0099FF, web de Lavadero Sepúlveda).
 * Copia exacta de app-movil/app/src/main/res/values/colors.xml (claro y oscuro).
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
}

export const claro: Colores = {
  primary: '#00629D',
  onPrimary: '#FFFFFF',
  primaryContainer: '#CFE5FF',
  onPrimaryContainer: '#001D34',
  secondary: '#51606F',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D5E4F7',
  onSecondaryContainer: '#0E1D2A',
  tertiary: '#7C5800',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFDEA6',
  onTertiaryContainer: '#271900',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#410002',
  background: '#F8F9FF',
  onBackground: '#191C20',
  surface: '#F8F9FF',
  onSurface: '#191C20',
  surfaceVariant: '#DEE3EB',
  onSurfaceVariant: '#42474E',
  outline: '#72777F',
  outlineVariant: '#C2C7CF',
  surfaceDim: '#D8DAE0',
  surfaceBright: '#F8F9FF',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F2F3FA',
  surfaceContainer: '#ECEEF4',
  surfaceContainerHigh: '#E6E8EE',
  surfaceContainerHighest: '#E1E2E8',
};

export const oscuro: Colores = {
  primary: '#99CBFF',
  onPrimary: '#003354',
  primaryContainer: '#004A77',
  onPrimaryContainer: '#CFE5FF',
  secondary: '#B9C8DA',
  onSecondary: '#233240',
  secondaryContainer: '#3A4857',
  onSecondaryContainer: '#D5E4F7',
  tertiary: '#F5BD48',
  onTertiary: '#412D00',
  tertiaryContainer: '#5E4200',
  onTertiaryContainer: '#FFDEA6',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  background: '#111418',
  onBackground: '#E1E2E8',
  surface: '#111418',
  onSurface: '#E1E2E8',
  surfaceVariant: '#42474E',
  onSurfaceVariant: '#C2C7CF',
  outline: '#8C9199',
  outlineVariant: '#42474E',
  surfaceDim: '#111418',
  surfaceBright: '#36393E',
  surfaceContainerLowest: '#0B0E13',
  surfaceContainerLow: '#191C20',
  surfaceContainer: '#1D2024',
  surfaceContainerHigh: '#272A2F',
  surfaceContainerHighest: '#32353A',
};
