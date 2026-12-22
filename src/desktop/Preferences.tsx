import { RefreshCw } from 'lucide-react';
import {
  WelcomeLayout,
  SettingsLayout,
  ConnectionRow,
} from '../features/workflows/PreferencesLayout';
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
  return (
    <WelcomeLayout
      as="main"
      layout="split"
      title={
        first
          ? t('Welcome to AI Inspect')
          : data?.connection === 'maintenance'
            ? t('Server maintenance')
            : data?.connection === 'incompatible'
              ? t('Update required')
              : t('Connection unavailable')
      }
      description={first && message(data.error ?? '')}
      languagePicker={<LanguagePicker />}
      label={first ? t('Configure connection') : t('Retry')}
      busy={busy}
      onConnect={first ? configure : refresh}
      secondary={
        !first && (
          <Button disabled={busy} onClick={configure}>
            {t('Configure connection')}
          </Button>
        )
      }
      error={message(error)}
      hint={first && t('Sign in to ChatGPT to create or repair workflows.')}
    />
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
  onReplay,
}: SetupProps & {
  access: AccountAccess;
  onAccess: (next: AccountAccess) => void;
  back: () => void;
  checked: number;
  onReplay: () => void;
}) {
  const { t, message, locale } = useLanguage();
  const label = useConnectionLabel(data?.connection, busy);
  const connected = !!data?.catalog;
  return (
    <main className="app-main">
      <SettingsLayout
        layout="rows"
        heading="h1"
        onBack={back}
        onReplay={onReplay}
        busy={busy}
        languagePicker={<LanguagePicker />}
        languageHint={t('Your language choice is saved on this device.')}
        details={
          <>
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
          </>
        }
      >
        <ConnectionRow
          kind="server"
          heading="h2"
          action={
            <div className="desktop-buttons">
              {data?.connection !== 'unconfigured' && (
                <Button disabled={busy} onClick={refresh}>
                  <RefreshCw className={busy ? 'spinner' : ''} size={16} />
                  {t('Check connection')}
                </Button>
              )}
              <Button disabled={busy} onClick={configure}>
                {t('Configure connection')}
              </Button>
            </div>
          }
        >
          <p role="status">{label}</p>
          {data?.endpoint && <p>{data.endpoint}</p>}
          {checked > 0 && data?.connection !== 'unconfigured' && (
            <small>
              {t('Last checked')} · {new Date(checked).toLocaleTimeString(locale)}
            </small>
          )}
          {error && <p role="alert">{message(error)}</p>}
          {data?.endpoint && (
            <p className="hint">
              {t(
                'Importing another connection clears drafts, folder choices and local workflow edits.',
              )}
            </p>
          )}
        </ConnectionRow>
        <ConnectionRow
          kind="account"
          heading="h2"
          action={
            connected &&
            data.accountSupported && (
              <Account disabled={busy || !!data.busy} onAccess={onAccess} settings />
            )
          }
        >
          <p role="status">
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
        </ConnectionRow>
      </SettingsLayout>
    </main>
  );
}
