import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export type AppLanguage = 'ru' | 'en';
export type AppTheme = 'black-burn' | 'purple-black' | 'snow-white' | 'midnight-blue';

const THEME_IDS: AppTheme[] = ['black-burn', 'purple-black', 'snow-white', 'midnight-blue'];

function normalizeTheme(value: string | null): AppTheme {
  if (value === 'light') return 'snow-white'; // прежнее сохранённое значение
  if (value && (THEME_IDS as readonly string[]).includes(value)) {
    return value as AppTheme;
  }
  return 'black-burn';
}

interface SettingsContextValue {
  language: AppLanguage;
  theme: AppTheme;
  setLanguage: (language: AppLanguage) => void;
  setTheme: (theme: AppTheme) => void;
  t: (key: string) => string;
}

const translations: Record<AppLanguage, Record<string, string>> = {
  ru: {
    settings: 'Настройки',
    language: 'Язык приложения',
    theme: 'Тема оформления',
    'black-burn': 'Black Burn',
    'purple-black': 'Purple Black',
    'snow-white': 'Snow White',
    'midnight-blue': 'Midnight Blue',
    russian: 'Русский',
    english: 'Английский',
    profile: 'Мой профиль',
    save: 'Сохранить',
    back: 'Назад',
  },
  en: {
    settings: 'Settings',
    language: 'App language',
    theme: 'Appearance',
    'black-burn': 'Black Burn',
    'purple-black': 'Purple Black',
    'snow-white': 'Snow White',
    'midnight-blue': 'Midnight Blue',
    russian: 'Russian',
    english: 'English',
    profile: 'My profile',
    save: 'Save',
    back: 'Back',
  },
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      return localStorage.getItem('sosok-language') === 'en' ? 'en' : 'ru';
    } catch {
      return 'ru';
    }
  });

  const [theme, setThemeState] = useState<AppTheme>(() => {
    try {
      return normalizeTheme(localStorage.getItem('sosok-theme'));
    } catch {
      return 'black-burn';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('sosok-language', language);
    } catch {
      // Настройки останутся доступны до закрытия страницы.
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('sosok-theme', theme);
    } catch {
      // Настройки останутся доступны до закрытия страницы.
    }

    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const setLanguage = (value: AppLanguage) => setLanguageState(value);
  const setTheme = (value: AppTheme) => setThemeState(value);

  const t = (key: string) => translations[language][key] ?? key;

  return (
    <SettingsContext.Provider
      value={{ language, theme, setLanguage, setTheme, t }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error('useSettings должен использоваться внутри SettingsProvider');
  }

  return context;
}  