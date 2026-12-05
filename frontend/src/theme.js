// src/theme.js

// Propriedades comuns a ambos os temas
const common = {
  fonts: {
    main: "'Inter', sans-serif",
  },
  borderRadius: '8px',
};

// Tema Escuro (o seu tema original)
export const darkTheme = {
  ...common,
  logoUrl: '/logo_core_dark.png',
  logoUrl1: '/logo_core_dark_short.png',
  colors: {
    primary: '#fcb535ff', // Dourado
    primaryHover: '#e6c358',
    primaryFocusRing: 'rgba(252, 181, 53, 0.2)',
    background: '#1A1A1A', // Preto
    cardBackground: '#252525', // Cinza escuro
    cardBorder: '#383838', // Borda cinza
    textMain: '#E0E0E0', // Texto claro
    textMuted: '#a0a0a0', // Texto secundário
    textDark: '#1A1A1A',
    textButton: '#212529', // Texto para fundos claros (botões)
    error: '#D32F2F',
    errorBg: 'rgba(29, 24, 24, 0.1)',
    success: '#66BB6A',
    successBg: 'rgba(102,187,106,0.15)',
    buttonSecondaryBg: '#4A4A4A',
    buttonSecondaryHoverBg: '#5A5A5A',
    textSmall: 'rgba(255, 255, 255, 1)',
    borderShadow: '#252525',
    sliderButton: 'rgb(37 37 37 / 80%)',
    sliderButtonHover: 'rgb(37 37 37 / 40%)',
    backgroundSelect: 'rgb(51, 51, 51)',
    inputBg: '#383838',
    inputBorder: '#555555',
    inputText: '#E0E0E0',
    disabledColor: 'rgb(85, 85, 85)',
    disabledBg: '#404040',
    disabledText: '#777777',
    lightGray: '#cccccc',
    hoverUnselected: '#fcb535ff',
    overlayBg: 'rgba(0,0,0,0.8)',
    tableHeaderBg: '#303030',
    hoverRowBg: '#2a2a2a',
    scrollbarTrackBg: '#252525',
    scrollbarThumbBg: '#555555',
    // Adicionais
    warning: '#FFA000',
    info: '#17a2b8',
    mediaButtonBg: '#6c757d',
    mediaButtonHoverBg: '#5a6268',
    cardBackgroundDarker: '#2C2C2C',
    successDark: '#388E3C',
  },
  boxShadow: 'none',
};

// Tema claro: papel quente, cartões brancos, dourado mais escuro para ler em fundo claro.
export const lightTheme = {
  ...common,
  logoUrl: '/logo_core_light.png',
  logoUrl1: '/logo_core_light_short.png',
  colors: {
    primary: '#B8860B',
    primaryHover: '#946C08',
    primaryFocusRing: 'rgba(184, 134, 11, 0.28)',
    background: '#F3F0E8',
    cardBackground: '#FFFFFF',
    cardBorder: '#D9D0C1',
    textMain: '#1C1915',
    textMuted: '#5E574C',
    textButton: '#1C1915',
    textDark: '#1C1915',
    error: '#B42318',
    errorBg: 'rgba(180, 35, 24, 0.08)',
    success: '#1F7A4D',
    successBg: 'rgba(31, 122, 77, 0.1)',
    buttonSecondaryBg: '#EFEBE3',
    buttonSecondaryHoverBg: '#E4DDD1',
    textSmall: '#1C1915',
    borderShadow: 'rgba(48, 36, 12, 0.08)',
    sliderButton: 'rgba(28, 25, 21, 0.55)',
    sliderButtonHover: 'rgba(28, 25, 21, 0.72)',
    backgroundSelect: '#FFFFFF',
    inputBg: '#FFFFFF',
    inputBorder: '#C9BBA6',
    inputText: '#1C1915',
    disabledColor: '#C9BBA6',
    disabledBg: '#EFEBE3',
    disabledText: '#8A8174',
    lightGray: '#5E574C',
    hoverUnselected: '#B8860B',
    overlayBg: 'rgba(28, 25, 21, 0.45)',
    tableHeaderBg: '#F7F4EE',
    hoverRowBg: '#F8F3E8',
    scrollbarTrackBg: '#EFEBE3',
    scrollbarThumbBg: '#C9BBA6',
    warning: '#B86E00',
    info: '#0F6E8C',
    mediaButtonBg: '#5C564C',
    mediaButtonHoverBg: '#3F3A33',
    cardBackgroundDarker: '#F7F4EE',
    successDark: '#16653E',
  },
  boxShadow: '0 1px 2px rgba(48, 36, 12, 0.05), 0 10px 28px rgba(48, 36, 12, 0.07)',
};
