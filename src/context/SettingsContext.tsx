import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export type AppLanguage = 'ru' | 'en';
export type AppTheme = 'dark' | 'light';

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
    dark: 'Тёмная',
    light: 'Светлая',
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
    dark: 'Dark',
    light: 'Light',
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
      return localStorage.getItem('sosok-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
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