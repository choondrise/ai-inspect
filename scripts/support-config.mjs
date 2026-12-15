import { z } from 'zod';

// These two public values are compiled into the renderer. Never expose the environment.
const publicUrl = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .max(512)
  .refine((value) => {
    const url = new URL(value);
    return (
      !url.username && !url.password && !url.port && !url.search && !url.hash && value === url.href
    );
  });

export function supportConfig(env, required = false) {
  const values = {
    email: env.AI_INSPECT_SUPPORT_EMAIL,
    privacyUrl: env.AI_INSPECT_PRIVACY_URL,
  };
  if (!required && !values.email && !values.privacyUrl) return null;
  const config = z
    .strictObject({ email: z.email().max(254), privacyUrl: publicUrl })
    .safeParse(values);
  if (!config.success)
    throw new Error(
      'Provide AI_INSPECT_SUPPORT_EMAIL and an HTTPS AI_INSPECT_PRIVACY_URL without credentials, queries or fragments.',
    );
  if (required) {
    const reserved = /(?:^|\.)(?:example\.(?:com|net|org)|example|localhost|test|invalid|local)$/i;
    if (
      reserved.test(config.data.email.split('@')[1]) ||
      reserved.test(new URL(config.data.privacyUrl).hostname)
    )
      throw new Error('Store builds require public support and privacy contacts.');
  }
  return config.data;
}
