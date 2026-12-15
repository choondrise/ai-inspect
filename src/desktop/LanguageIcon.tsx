import type { Locale } from '../shared/localization';

// Inline artwork keeps both flags visible when the OS lacks flag emoji.
export function LanguageIcon({ locale }: { locale: Locale }) {
  return (
    <svg
      className="language-flag"
      viewBox="0 0 24 16"
      aria-hidden="true"
      focusable="false"
      fill="var(--white)"
    >
      {locale === 'hr' ? (
        <>
          <path fill="var(--flag-red)" d="M0 0h24v6H0z" />
          <path d="M0 5.33h24v5.34H0z" />
          <path fill="var(--flag-blue)" d="M0 10.67h24V16H0z" />
          <path fill="var(--flag-blue)" d="M8 4l1-2 2 1 1-2 1 2 2-1 1 2-1 2H9z" />
          <path stroke="var(--white)" d="M9 5h6v5q0 2-3 3-3-1-3-3z" />
          <path
            fill="var(--flag-red)"
            d="M9 5h2v2H9zm4 0h2v2h-2zm-2 2h2v2h-2zM9 9h2v2H9zm4 0h2v2h-2zm-2 2h2v1.5h-2z"
          />
        </>
      ) : (
        <>
          <path fill="var(--flag-blue)" d="M0 0h24v16H0z" />
          <path stroke="var(--white)" strokeWidth="4" d="M0 0l24 16M0 16L24 0" />
          <path stroke="var(--flag-red)" strokeWidth="2" d="M0 0l24 16M0 16L24 0" />
          <path stroke="var(--white)" strokeWidth="6" d="M12 0v16M0 8h24" />
          <path stroke="var(--flag-red)" strokeWidth="3" d="M12 0v16M0 8h24" />
        </>
      )}
    </svg>
  );
}
