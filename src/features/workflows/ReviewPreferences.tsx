import { Check, LoaderCircle, RefreshCw } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { LanguageIcon } from '../../desktop/LanguageIcon';
import '../../desktop/language.css';

import { LANGUAGE } from '../../shared/language';
import { language, type Locale } from '../../shared/localization';
import { Button } from '../../shared/ui';
import { WelcomeLayout, SettingsLayout, ConnectionRow } from './PreferencesLayout';
import type { Scenario } from './model';

type Account = 'unknown' | 'signedOut' | 'ready';
const Preferences = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  account: Account;
  setAccount: (account: Account) => void;
} | null>(null);

export function ReviewPreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>('en');
  const [account, setAccount] = useState<Account>('unknown');
  return (
    <Preferences value={{ locale, setLocale, account, setAccount }}>
      <LANGUAGE value={language(locale)}>{children}</LANGUAGE>
    </Preferences>
  );
}

function usePreferences() {
  const current = useContext(Preferences);
  if (!current) throw new Error('Review preferences are unavailable.');
  return { ...current, ...language(current.locale), hr: current.locale === 'hr' };
}

function LanguageOptions() {
  const { locale, setLocale, t } = usePreferences();
  return (
    <div className="language-picker" role="group" aria-label={t('Language')}>
      {(['en', 'hr'] as const).map((code) => (
        <Button
          key={code}
          lang={code}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
        >
          <LanguageIcon locale={code} />
          {code === 'en' ? 'English' : 'Hrvatski'}
          <Check size={16} aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}

function useDemoDelay() {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (finish: () => void) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(finish, 850);
  };
}

export function Welcome({
  layout,
  scenario,
  onConnected,
}: {
  layout: 'split' | 'center';
  scenario: Scenario;
  onConnected: () => void;
}) {
  const { t, hr } = usePreferences();
  const [state, setState] = useState<'idle' | 'connecting' | 'failed'>('idle');
  const delay = useDemoDelay();
  const busy = state === 'connecting';
  const failed = state === 'failed';
  function connect() {
    setState('connecting');
    delay(() => {
      if (scenario === 'issue' && !failed) setState('failed');
      else onConnected();
    });
  }
  return (
    <WelcomeLayout
      layout={layout}
      title={t('Welcome to AI Inspect')}
      description={
        hr
          ? 'Povežite se s probnim poslužiteljem i upoznajte aplikaciju uz ogledne dokumente.'
          : 'Connect to the demo server for a guided tour using sample documents.'
      }
      languagePicker={<LanguageOptions />}
      error={
        failed &&
        (hr
          ? 'Poslužitelj nije odgovorio. Pokušajte ponovno.'
          : 'The demo server didn’t respond. Try connecting again.')
      }
      onConnect={connect}
      busy={busy}
      label={
        failed
          ? hr
            ? 'Pokušaj ponovno'
            : 'Retry connection'
          : hr
            ? 'Poveži se s probnim poslužiteljem'
            : 'Connect to demo server'
      }
      hint={
        hr
          ? 'Izvanmrežni prikaz bez slanja podataka.'
          : 'Offline preview. No files or credentials are sent.'
      }
    />
  );
}

function ServerPreview() {
  const { t, hr } = usePreferences();
  const [state, setState] = useState<'online' | 'checking' | 'checked'>('online');
  const delay = useDemoDelay();
  const busy = state === 'checking';
  return (
    <ConnectionRow
      kind="server"
      action={
        <Button
          disabled={busy}
          onClick={() => {
            setState('checking');
            delay(() => setState('checked'));
          }}
        >
          <RefreshCw className={busy ? 'spinner' : ''} size={16} />
          {t('Check connection')}
        </Button>
      }
    >
      <p role="status">
        {busy
          ? t('Connecting…')
          : state === 'checked'
            ? hr
              ? 'Provjera uspješna'
              : 'Connection verified'
            : t('Server connected')}{' '}
        · demo.example.org
      </p>
    </ConnectionRow>
  );
}

function AccountPreview() {
  const { t, hr, account, setAccount } = usePreferences();
  const [busy, setBusy] = useState(false);
  const delay = useDemoDelay();
  const signingIn = account === 'signedOut';
  return (
    <ConnectionRow
      kind="account"
      action={
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            delay(() => {
              setBusy(false);
              setAccount(account === 'unknown' ? 'signedOut' : 'ready');
            });
          }}
        >
          {busy && <LoaderCircle className="spinner" size={16} />}
          {signingIn ? (hr ? 'Simuliraj prijavu' : 'Simulate sign-in') : t('Check account')}
        </Button>
      }
    >
      <p role="status">
        {busy
          ? t('Checking access…')
          : account === 'unknown'
            ? t('Access not checked yet.')
            : signingIn
              ? t('Signed out')
              : t('Signed in')}
      </p>
    </ConnectionRow>
  );
}

export function Settings({
  layout,
  onReplay,
  onBack,
}: {
  layout: 'cards' | 'rows';
  onReplay: () => void;
  onBack: () => void;
}) {
  const { t } = usePreferences();
  return (
    <SettingsLayout
      layout={layout}
      onReplay={onReplay}
      onBack={onBack}
      languagePicker={<LanguageOptions />}
      languageHint={t('Choose the language for the app and walkthrough.')}
    >
      <ServerPreview />
      <AccountPreview />
    </SettingsLayout>
  );
}
