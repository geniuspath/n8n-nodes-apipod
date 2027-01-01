import tsParser from '@typescript-eslint/parser';
import n8nNodesBase from 'eslint-plugin-n8n-nodes-base';

const packageJsonProcessor = {
  preprocess(text) {
    return [`(${text})\n`];
  },
  postprocess(messages) {
    return messages[0];
  },
};

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'scripts/**', 'tests/**', 'workflows/**'],
  },
  {
    files: ['package.json'],
    plugins: {
      'n8n-nodes-base': n8nNodesBase,
    },
    processor: packageJsonProcessor,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
    },
    rules: {
      ...n8nNodesBase.configs.community.rules,
    },
  },
  {
    files: ['credentials/**/*.ts'],
    plugins: {
      'n8n-nodes-base': n8nNodesBase,
    },
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: './tsconfig.json',
        sourceType: 'module',
      },
    },
    rules: {
      ...n8nNodesBase.configs.credentials.rules,
      // Community credentials must use full https:// documentation URLs rather than built-in camelCase slugs.
      'n8n-nodes-base/cred-class-field-documentation-url-miscased': 'off',
    },
  },
  {
    files: ['nodes/**/*.ts'],
    plugins: {
      'n8n-nodes-base': n8nNodesBase,
    },
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: './tsconfig.json',
        sourceType: 'module',
      },
    },
    rules: {
      ...n8nNodesBase.configs.nodes.rules,
      // @n8n/scan-community-package requires NodeConnectionTypes.Main instead of string literal 'main'.
      'n8n-nodes-base/node-class-description-inputs-wrong-regular-node': 'off',
      'n8n-nodes-base/node-class-description-outputs-wrong': 'off',
    },
  },
];
