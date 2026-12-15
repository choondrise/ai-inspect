import {
  ArrowLeft,
  ArrowRight,
  CircleUserRound,
  Compass,
  Languages,
  LoaderCircle,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { BrandLogo } from '../../shared/BrandLogo';
import { useLanguage } from '../../shared/language';
import { Button } from '../../shared/ui';
import { Support } from './Support';
import { FileTypeIcon } from './FileTypeIcon';
import './reviewPreferences.css';

type WelcomeProps = {
  layout: 'split' | 'center';
  as?: 'main' | 'div';
  title: string;
  description: ReactNode;
  languagePicker: ReactNode;
  label: string;
  busy: boolean;
  onConnect: () => void;
  secondary?: ReactNode;
  error?: ReactNode;
  hint?: ReactNode;
};

export function WelcomeLayout({
  layout,
  as: Container = 'div',
  title,
  description,
  languagePicker,
  label,
  busy,
  onConnect,
  secondary,
  error,
  hint,
}: WelcomeProps) {
  const { t, locale } = useLanguage();
  const Title = Container === 'main' ? 'h1' : 'h2';
  return (
    <Container className="review-welcome" lang={locale}>
      <div className="welcome-panel" data-layout={layout}>
        <div className="welcome-art" aria-hidden="true">
          <div className="welcome-orbit">
            <BrandLogo />
            {['xlsx', 'pdf', 'docx', 'jpg'].map((ext) => (
              <FileTypeIcon key={ext} large filename={'document.' + ext} />
            ))}
          </div>
        </div>
        <div className="welcome-content">
          <div>
            <Title>{title}</Title>
            {description && <p>{description}</p>}
          </div>
          {languagePicker}
          <div className="welcome-action">
            <div role="alert">{error}</div>
            <Button tone="primary" onClick={onConnect} disabled={busy}>
              {busy ? <LoaderCircle className="spinner" size={18} /> : <Server size={18} />}
              <span>{busy ? t('Connecting…') : label}</span>
              {!busy && <ArrowRight size={18} />}
            </Button>
            <span className="sr-only" role="status">
              {busy ? t('Connecting…') : ''}
            </span>
            {secondary}
            <Support />
            {hint && (
              <small>
                <ShieldCheck size={16} />
                {hint}
              </small>
            )}
          </div>
        </div>
      </div>
    </Container>
  );
}

type SettingsProps = {
  layout: 'cards' | 'rows';
  heading?: 'h1' | 'h2';
  onBack: () => void;
  onReplay: () => void;
  busy?: boolean;
  languagePicker: ReactNode;
  languageHint: string;
  children: ReactNode;
  details?: ReactNode;
};

export function SettingsLayout({
  layout,
  heading: Heading = 'h2',
  onBack,
  onReplay,
  busy,
  languagePicker,
  languageHint,
  children,
  details,
}: SettingsProps) {
  const { locale, t } = useLanguage();
  const Title = Heading === 'h1' ? 'h2' : 'h3';
  return (
    <div className="review-settings" lang={locale}>
      <Button tone="quiet" className="back" onClick={onBack} disabled={busy}>
        <ArrowLeft size={16} />
        {t('Back')}
      </Button>
      <div className="app-heading">
        <Heading>{t('Settings')}</Heading>
      </div>
      <div className="settings-options" data-layout={layout}>
        <section data-tour="replay">
          <Compass />
          <div>
            <Title>{t('Guided walkthrough')}</Title>
            <p>
              {t('Practice running a workflow, reviewing files and creating your own automation.')}
            </p>
          </div>
          <Button tone="primary" onClick={onReplay} disabled={busy}>
            {t('Replay walkthrough')}
            <ArrowRight size={16} />
          </Button>
        </section>
        {children}
        <section data-tour="language">
          <Languages />
          <div>
            <Title>{t('Language')}</Title>
            <p>{languageHint}</p>
          </div>
          {languagePicker}
        </section>
        <section data-tour="about">
          <BrandLogo />
          <div>
            <Title>AI Inspect · v{__APP_VERSION__}</Title>
            <p lang="en">Powered by "Code Inspect" Intelligence</p>
            {details}
          </div>
          <Support />
        </section>
      </div>
    </div>
  );
}

export function ConnectionRow({
  kind,
  heading: Title = 'h3',
  children,
  action,
}: {
  kind: 'server' | 'account';
  heading?: 'h2' | 'h3';
  children: ReactNode;
  action: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <section data-tour={kind}>
      {kind === 'server' ? <Server /> : <CircleUserRound />}
      <div>
        <Title>{kind === 'server' ? t('Server') : t('ChatGPT account')}</Title>
        {children}
      </div>
      {action}
    </section>
  );
}
