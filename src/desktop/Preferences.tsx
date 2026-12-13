import {
  ArrowLeft,
  CheckCircle2,
  CircleUserRound,
  Languages,
  Server,
  Info,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unplug,
} from 'lucide-react';
import { useLanguage } from '../shared/language';
import { Button } from '../shared/ui';
import { LanguagePicker } from './LanguageProvider';
import { Account, type AccountAccess } from './Account';
import type { Reply } from './contract';

const labels = {
  unconfigured: 'Not configured',
  online: 'Server connected',
  busy: 'Server busy',
  maintenance: 'Server maintenance',
  incompatible: 'Update required',
  offline: 'Server unavailable',
} as const;
export function useConnectionLabel(state: Reply['connection'], busy: boolean) {
  const { t } = useLanguage();
  return busy ? t('Connecting…') : t(labels[state ?? 'offline']);
}

type SetupProps = {
  data: Reply | undefined;
  error: string | undefined;
  busy: boolean;
  configure: () => void;
  refresh: () => void;
};
export function Setup({ data, error, busy, configure, refresh }: SetupProps) {
  const { t, message } = useLanguage();
  const first = data?.connection === 'unconfigured';
  const Icon = first ? Plug : Unplug;
  return (
    <main className="app-main setup-page">
      <div className="setup-panel">
        <div className="preference-icon">
          <Icon size={24} />
        </div>
        <h1>
          {first
            ? t('Welcome to AI Inspect')
            : data?.connection === 'maintenance'
              ? t('Server maintenance')
              : data?.connection === 'incompatible'
                ? t('Update required')
                : t('Connection unavailable')}
        </h1>
        {first ? (
          <>
            <p>{t('Connect to your server to load its workflows.')}</p>
            <LanguagePicker />
            <div className="setup-steps">
              <div>
                <Server />
                <div>
                  <h2>{t('Connect your server')}</h2>
                  <p>{message(data.error ?? '')}</p>
                </div>
              </div>
              <div>
                <Sparkles />
                <div>
                  <h2>{t('Set up ChatGPT · Optional')}</h2>
                  <p>
                    {t(
                      'Sign in to create workflows. You can run existing workflows without signing in.',
                    )}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : null}
        {error && <p role="alert">{message(error)}</p>}
        <div className="desktop-buttons">
          <Button tone={first ? 'primary' : 'default'} disabled={busy} onClick={configure}>
            {t('Configure connection')}
          </Button>
          {!first && (
            <Button tone="primary" disabled={busy} onClick={refresh}>
              {t('Retry')}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

export function Preferences({
  data,
  error,
  busy,
  configure,
  refresh,
  access,
  onAccess,
  back,
  checked,
}: SetupProps & {
  access: AccountAccess;
  onAccess: (next: AccountAccess) => void;
  back: () => void;
  checked: number;
}) {
  const { t, message, locale } = useLanguage();
  const label = useConnectionLabel(data?.connection, busy);
  const connected = !!data?.catalog;
  return (
    <main className="app-main preferences">
      <Button tone="quiet" className="back" onClick={back} disabled={busy}>
        <ArrowLeft size={16} />
        {t('Back')}
      </Button>
      <h1>{t('Settings')}</h1>
      <section>
        <div className="preference-row">
          <Server />
          <div>
            <h2>{t('Server')}</h2>
            <p role="status">{label}</p>
            {data?.endpoint && <p>{data.endpoint}</p>}
            {checked > 0 && data?.connection !== 'unconfigured' && (
              <small>
                {t('Last checked')} · {new Date(checked).toLocaleTimeString(locale)}
              </small>
            )}
          </div>
          <div className="desktop-buttons">
            {data?.connection !== 'unconfigured' && (
              <Button disabled={busy} onClick={refresh}>
                <RefreshCw size={16} />
                {t('Check connection')}
              </Button>
            )}
            <Button disabled={busy} onClick={configure}>
              {t('Configure connection')}
            </Button>
          </div>
        </div>
        {error && <p role="alert">{message(error)}</p>}
        {data?.endpoint && (
          <p className="hint">
            {t(
              'Importing another connection clears drafts, folder choices and local workflow edits.',
            )}
          </p>
        )}
      </section>
      <section className="preference-row">
        <CircleUserRound />
        <div>
          <h2>{t('ChatGPT account')}</h2>
          <p>
            {!connected
              ? t('Connect your server first.')
              : !data.accountSupported
                ? t('This server does not support account setup.')
                : access === 'ready'
                  ? t('Signed in')
                  : access === 'signedOut'
                    ? t('Signed out')
                    : access === 'failed'
                      ? t('Access could not be verified.')
                      : t('Access not checked yet.')}
          </p>
        </div>
        {connected && data.accountSupported && (
          <Account disabled={busy || !!data.busy} onAccess={onAccess} settings />
        )}
      </section>
      <section className="preference-row">
        <Languages />
        <div>
          <h2>{t('Language')}</h2>
          <p>{t('Applies until you close the app.')}</p>
        </div>
        <LanguagePicker />
      </section>
      <section className="preference-row">
        <Info />
        <div>
          <h2>AI Inspect · v{__APP_VERSION__}</h2>
          {data?.revision && (
            <p>
              {t('Server revision')} · {data.revision}
            </p>
          )}
          {connected && (
            <p>
              {data.authoring &&
              data.repairSupported &&
              data.accountSupported &&
              data.metadataSupported
                ? t('All desktop features supported.')
                : t('Some features need a server update. Contact your administrator.')}
            </p>
          )}
        </div>
        {connected && <ShieldCheck aria-hidden="true" />}
      </section>
    </main>
  );
}

export function AccountPrompt({ dismiss }: { dismiss: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="account-prompt">
      <CheckCircle2 size={18} />
      <p>{t('Your workflows are ready. Open ChatGPT account to set up authoring.')}</p>
      <Button tone="quiet" onClick={dismiss}>
        {t('Dismiss')}
      </Button>
    </div>
  );
}
