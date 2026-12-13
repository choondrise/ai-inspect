import { useEffect, useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AppDialog } from '../features/workflows/AppDialog';
import { Button } from '../shared/ui';
import { useLanguage } from '../shared/language';
import type { Reply } from './contract';

type Action = 'start' | 'poll' | 'cancel' | 'check';
function request(session: string, action: Action) {
  return window.inspect.workflow({ operation: { kind: 'account', session, action } });
}
export type AccountAccess = 'unknown' | 'ready' | 'failed' | 'signedOut';
export function Account({
  disabled,
  onAccess,
  settings = false,
}: {
  disabled: boolean;
  onAccess: (next: AccountAccess) => void;
  settings?: boolean;
}) {
  const { t } = useLanguage();
  const id = useId();
  const [session, show] = useState('');
  const [account, set] = useState<Reply['account']>();
  const { mutate, isPending } = useMutation({
    gcTime: 0,
    mutationFn: ({ session, action }: { session: string; action: Action }) =>
      request(session, action),
    onSuccess(reply, { action }) {
      const next = reply.account;
      if (settings && next?.state !== 'waiting')
        onAccess(
          next?.state === 'ready'
            ? 'ready'
            : next?.state === 'signedOut' || next?.state === 'cancelled'
              ? 'signedOut'
              : 'failed',
        );
      if (action === 'cancel' && next?.state === 'cancelled') {
        show('');
        set(undefined);
        return;
      }
      if (next?.state === 'waiting') set((old) => ({ ...old, ...next }));
      else set(next ?? { state: 'failed' });
    },
    onError: () => {
      if (settings) onAccess('failed');
      set({ state: 'failed' });
    },
  });
  const waiting = account?.state === 'waiting';
  useEffect(() => {
    if (!waiting || isPending || !session) return;
    const timer = setTimeout(() => mutate({ session, action: 'poll' }), 2000);
    return () => clearTimeout(timer);
  }, [waiting, isPending, mutate, session]);
  function check(action: 'start' | 'check') {
    const key = crypto.randomUUID();
    set(undefined);
    show(key);
    mutate({ session: key, action });
  }
  function close() {
    if (isPending) return;
    if (waiting) {
      mutate({ session, action: 'cancel' });
      return;
    }
    if (!settings && account?.state === 'ready') onAccess('ready');
    show('');
    set(undefined);
  }
  const state = account?.state;
  return (
    <>
      <Button disabled={disabled} onClick={() => check(settings ? 'check' : 'start')}>
        {settings ? t('Check account') : t('Sign in to ChatGPT')}
      </Button>
      {session && (
        <AppDialog label={id} onClose={close}>
          <section className="trial-layout">
            <h2 id={id}>{t('ChatGPT account')}</h2>
            <p>
              {t(
                'Use your own ChatGPT subscription on this dedicated server. Saved workflows and reports work without sign-in.',
              )}
            </p>
            <div role="status">
              {!state ? (
                t('Checking access…')
              ) : state === 'ready' ? (
                t('Authoring is ready.')
              ) : state === 'waiting' ? (
                <>
                  <p>
                    {t('Open this address in your browser and enter the code. Never share it.')}
                  </p>
                  <p>{account?.url}</p>
                  <strong>{account?.code}</strong>
                  <p>{t('Waiting for approval…')}</p>
                </>
              ) : state === 'expired' ? (
                t('Sign-in expired. Try again.')
              ) : state === 'unavailable' ? (
                t('Could not verify access to the required model. Contact the installer.')
              ) : state === 'signedOut' ? (
                t('Signed out')
              ) : (
                t('Could not verify sign-in. Check the connection and try again.')
              )}
            </div>
            <div className="form-actions">
              <Button disabled={isPending} onClick={close}>
                {waiting ? t('Cancel') : t('Close account window')}
              </Button>
              {state === 'signedOut' ? (
                <Button tone="primary" onClick={() => check('start')}>
                  {t('Sign in to ChatGPT')}
                </Button>
              ) : (
                state &&
                !waiting &&
                state !== 'ready' && (
                  <Button onClick={() => check(settings ? 'check' : 'start')}>{t('Retry')}</Button>
                )
              )}
            </div>
          </section>
        </AppDialog>
      )}
    </>
  );
}
