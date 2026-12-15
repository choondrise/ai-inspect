import { z } from 'zod';
import { supportConfig } from '../scripts/support-config.mjs';
import { english, croatian } from './content.mjs';

const plain = z
  .string()
  .trim()
  .min(1)
  .max(8192)
  .refine((value) => !/[\p{Cf}<>]/u.test(value));
const details = z.strictObject({
  publisher: plain.pipe(z.string().max(256)),
  en: plain,
  hr: plain,
});

// The public directory has no scripts, telemetry, form submissions or network dependencies.
// Only approved public text crosses into the output. Keep drafts independent of the shell.
function publicInfo(env) {
  const { email } = supportConfig(env, true);
  const fields = details.safeParse({
    publisher: env.AI_INSPECT_PUBLISHER_DISPLAY_NAME,
    en: env.AI_INSPECT_PRIVACY_EN,
    hr: env.AI_INSPECT_PRIVACY_HR,
  });
  if (!fields.success)
    throw new Error(
      'Provide the public publisher name and reviewed English and Croatian privacy details.',
    );
  return { ...fields.data, email };
}

function escape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const file = (text, privacy) =>
  text === english
    ? privacy
      ? 'privacy.html'
      : 'index.html'
    : privacy
      ? 'privatnost.html'
      : 'hr.html';

function page(text, privacy, info, draft) {
  const other = text === english ? croatian : english;
  const title = privacy ? text.privacy : text.support;
  const description = privacy ? text.privacyIntro : text.supportIntro;
  const address = info
    ? `<a href="mailto:${escape(info.email)}">${escape(info.email)}</a>`
    : text.unavailable;
  const sections = privacy
    ? [[text.operator, info?.[text.code] ?? text.pending], ...text.sections]
    : text.help;
  return `<!doctype html>
<html lang="${text.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
  ${!draft ? '' : '<meta name="robots" content="noindex,nofollow">'}
  <title>${title} | AI Inspect</title>
  <meta name="description" content="${escape(description)}">
  <link rel="icon" href="logo.png">
  <link rel="stylesheet" href="site.css">
  <link rel="alternate" hreflang="${other.code}" href="${file(other, privacy)}">
</head>
<body>
  <a class="skip" href="#content">${text.skip}</a>
  <header>
    <div class="wrap bar">
      <div class="brand"><img src="logo.png" width="36" height="36" alt="">AI Inspect</div>
      <nav aria-label="${text.navigation}">
        <a ${privacy ? '' : 'aria-current="page"'} href="${file(text, false)}">${text.support}</a>
        <a ${privacy ? 'aria-current="page"' : ''} href="${file(text, true)}">${text.privacy}</a>
        <a lang="${other.code}" hreflang="${other.code}" href="${file(other, privacy)}">${other.language}</a>
      </nav>
    </div>
  </header>
  <main id="content" tabindex="-1">
    <div class="wrap">
      ${!draft ? '' : `<p class="draft">${text.draft}</p>`}
      <h1>${title}</h1>
      <p class="intro">${description}</p>
      <div class="layout">
        <aside>
          <h2>${privacy ? text.contact : text.report}</h2>
          ${privacy ? '' : `<p>${text.how}</p>`}
          <p>${text.warning}</p>
          ${address}
        </aside>
        <div class="topics">
          ${sections.map(([heading, body]) => `<section><h2>${heading}</h2><p>${escape(body)}</p></section>`).join('\n')}
        </div>
      </div>
    </div>
  </main>
  <footer>
    <div class="wrap bar">
      <div><strong>AI Inspect</strong>${info ? `<br>${escape(info.publisher)}` : ''}</div>
      <div><a href="${file(text, false)}">${text.support}</a><br><a href="${file(text, true)}">${text.privacy}</a></div>
      <div>${text.contact}<br>${address}</div>
    </div>
  </footer>
</body>
</html>
`;
}

export function pages(publicEnvironment) {
  const info = publicEnvironment && publicInfo(publicEnvironment);
  return render(info, !publicEnvironment);
}

// Review the configured mailbox without implying that disclosures are approved.
export function contactPreview(env) {
  const { email } = supportConfig(env, true);
  const publisher = details.shape.publisher.parse(env.AI_INSPECT_PUBLISHER_DISPLAY_NAME);
  return render({ email, publisher }, true);
}

function render(info, draft) {
  return [english, croatian].flatMap((text) =>
    [false, true].map((privacy) => [file(text, privacy), page(text, privacy, info, draft)]),
  );
}
