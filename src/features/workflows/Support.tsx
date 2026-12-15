import { CircleHelp, Flag } from 'lucide-react';
import { useId, useState } from 'react';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { AppDialog } from './AppDialog';

function Contact({ label, value }: { label: string; value: string }) {
  return (
    <label>
      {label}
      <input type="text" readOnly value={value} onFocus={(event) => event.currentTarget.select()} />
    </label>
  );
}

// This component receives no conversation, diagnostic data or attachment handles.
export function Support({ report = false }: { report?: boolean }) {
  const { t, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const title = useId();
  const label = report ? t('Report response') : t('Help and privacy');
  const contact = __SUPPORT__;
  return (
    <>
      <Button
        tone="quiet"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {report ? (
          <Flag size={15} aria-hidden="true" />
        ) : (
          <>
            <CircleHelp size={16} aria-hidden="true" />
            {label}
          </>
        )}
      </Button>
      {open && (
        <AppDialog
          className="support-dialog"
          label={title}
          description={title + '-hint'}
          onClose={() => setOpen(false)}
        >
          <div lang={locale}>
            <h2 id={title}>{label}</h2>
            <p id={title + '-hint'}>
              {report
                ? t(
                    'To report inappropriate AI content, email the developer with a brief description of what went wrong.',
                  )
                : t(
                    'Ask your administrator for a connection file. For app support, privacy questions or reports of inappropriate AI content, email the developer.',
                  )}
            </p>
            {contact ? (
              <>
                {contact.email.endsWith('.invalid') && (
                  <p className="notice">{t('Preview only. These addresses are examples.')}</p>
                )}
                <Contact label={t('Developer email')} value={contact.email} />
                {report && (
                  <Contact
                    label={t('Suggested subject')}
                    value={t('AI Inspect · Inappropriate AI content')}
                  />
                )}
                <p>
                  {t(
                    'Copy the address into your email app. Leave out names, files and confidential details. AI Inspect sends nothing automatically.',
                  )}
                </p>
              </>
            ) : (
              <p className="notice">
                {t(
                  'This build has no support address. Ask your administrator to contact the developer.',
                )}
              </p>
            )}
            {!report && (
              <>
                <h3>{t('How your data is used')}</h3>
                <p>
                  {t(
                    'Your server processes selected files. AI authoring can share prompts and document content with OpenAI. Published examples may stay on the server after you delete a workflow.',
                  )}
                </p>
                {contact && (
                  <Contact
                    label={t('Privacy policy · Copy into your browser')}
                    value={contact.privacyUrl}
                  />
                )}
              </>
            )}
            <div className="form-actions">
              <Button onClick={() => setOpen(false)}>{t('Close')}</Button>
            </div>
          </div>
        </AppDialog>
      )}
    </>
  );
}
