import { Check } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { LANGUAGE, useLanguage } from '../shared/language';
import { language, preferredLocale, type Locale } from '../shared/localization';
import { Button } from '../shared/ui';
import { LanguageIcon } from './LanguageIcon';
import './language.css';

const SwitchLanguage = createContext<((locale: Locale) => void) | undefined>(undefined);
const languages = [
  { code: 'en', name: 'English' },
  { code: 'hr', name: 'Hrvatski' },
] as const;
const preferenceKey = 'ai-inspect.language';
function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'en' || saved === 'hr') return saved;
  } catch {
    // An unavailable profile must not prevent startup.
  }
  return preferredLocale(navigator.language);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  const [saveFailed, setSaveFailed] = useState(false);
  function choose(next: Locale) {
    setLocale(next);
    try {
      localStorage.setItem(preferenceKey, next);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }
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
      <SwitchLanguage value={choose}>
        {children}
        {saveFailed && (
          <p role="alert">{current.t('Could not save your language on this device.')}</p>
        )}
        {failed && (
          <p role="alert">{current.t('Could not update the language of system dialogs.')}</p>
        )}
      </SwitchLanguage>
    </LANGUAGE>
  );
}
export function LanguagePicker() {
  const { locale, t } = useLanguage();
  const setLocale = useContext(SwitchLanguage);
  return (
    <div className="language-picker" role="group" aria-label={t('Language')}>
      {languages.map(({ code, name }) => (
        <Button
          key={code}
          lang={code}
          aria-pressed={locale === code}
          onClick={() => setLocale?.(code)}
        >
          <LanguageIcon locale={code} />
          {name}
          <Check size={16} aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
