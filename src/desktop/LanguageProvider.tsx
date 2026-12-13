import { Languages } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { LANGUAGE, useLanguage } from '../shared/language';
import { language, preferredLocale, type Locale } from '../shared/localization';

const SwitchLanguage = createContext<((locale: Locale) => void) | undefined>(undefined);
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(() => preferredLocale(navigator.language));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    document.documentElement.lang = locale;
    let active = true;
    void window.inspect.language({ locale }).then(
      () => {
        if (active) setFailed(false);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [locale]);
  const current = language(locale);
  return (
    <LANGUAGE value={current}>
      <SwitchLanguage value={setLocale}>
        {children}
        {failed && (
          <p role="alert">{current.t('Could not update the language of system dialogs.')}</p>
        )}
      </SwitchLanguage>
    </LANGUAGE>
  );
}
export function LanguageSwitch({ collapsed }: { collapsed: boolean }) {
  const { locale } = useLanguage();
  const setLocale = useContext(SwitchLanguage);
  const target = locale === 'en' ? 'hr' : 'en';
  const label = target === 'hr' ? 'Hrvatski' : 'English';
  return (
    <button
      type="button"
      lang={target}
      title={label}
      aria-label={label}
      onClick={() => setLocale?.(target)}
    >
      <Languages size={17} aria-hidden="true" />
      {!collapsed && label}
    </button>
  );
}
