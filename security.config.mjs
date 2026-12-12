import security from 'eslint-plugin-security';
import tseslint from 'typescript-eslint';

export default [
  {
    files: ['**/*.{mjs,ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { security },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'security/detect-unsafe-regex': 'error',
      'security/detect-bidi-characters': 'error',
      'security/detect-eval-with-expression': 'error',
      'security/detect-new-buffer': 'error',
      'security/detect-non-literal-require': 'error',
      'security/detect-child-process': 'error',
      'security/detect-buffer-noassert': 'error',
    },
  },
];
