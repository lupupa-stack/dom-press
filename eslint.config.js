import typesLast from './eslint-rules/types-last.js'
import htmlTreeNewline from './eslint-rules/html-tree-newline.js'
import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
import noRelativeImportPaths from 'eslint-plugin-no-relative-import-paths'
import stylistic from '@stylistic/eslint-plugin'

// Reuse the plugin's diagnostics and fixer for every form of module reference.
const baseAbsoluteImportRule = noRelativeImportPaths.rules['no-relative-import-paths']
const absoluteImports = {
  rules: {
    'no-relative-import-paths': {
      ...baseAbsoluteImportRule,
      create(context) {
        const visitors = baseAbsoluteImportRule.create(context)
        const check = visitors.ImportDeclaration

        return {
          ...visitors,
          ExportNamedDeclaration(node) {
            if (node.source) check(node)
          },
          ExportAllDeclaration: check,
          ImportExpression(node) {
            if (node.source.type === 'Literal' && typeof node.source.value === 'string') check(node)
          },
          TSImportType(node) {
            const argument = node.argument ?? node.source
            const source = argument.type === 'TSLiteralType' ? argument.literal : argument
            if (source.type === 'Literal' && typeof source.value === 'string') check({ ...node, source })
          },
        }
      },
    },
  },
}

const importsFirst = {
  selector: 'Program > :not(ImportDeclaration) ~ ImportDeclaration',
  message: 'Place all imports at the beginning of the file, before other code.',
}

export default ts.config(
  { ignores: ['**/dist/**', '**/.vite/**', '**/.test-build/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  stylistic.configs.customize(
    {
      indent: 2,
      quotes: 'single',
      semi: false,
      commaDangle: 'always-multiline',
      arrowParens: true,
      braceStyle: '1tbs',
      quoteProps: 'as-needed',
      jsx: false,
    },
  ),
  {
    rules: {
      'no-restricted-syntax': ['error', importsFirst],
      'no-fallthrough': ['error', { allowEmptyCase: true }],
      '@stylistic/max-len': ['warn', {
        code: 120,
        tabWidth: 2,
        ignoreUrls: true,
        ignoreRegExpLiterals: true,
        ignorePattern: '^import ',
      }],
      'one-var': ['error', { const: 'never', let: 'never' }],
      '@stylistic/object-curly-newline': ['error', {
        TSTypeLiteral: 'always',
        TSInterfaceBody: 'always',
        ObjectExpression: { multiline: true, consistent: true },
      }],
      '@stylistic/object-property-newline': ['error', { allowAllPropertiesOnSameLine: true }],
      '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: false }],
      '@stylistic/lines-between-class-members': ['error', 'always'],
      '@stylistic/function-paren-newline': ['error', 'multiline-arguments'],
      '@stylistic/function-call-argument-newline': ['error', 'consistent'],
      '@stylistic/newline-per-chained-call': 'off',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', 'vite.config.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.ts'],
    plugins: {
      'no-relative-import-paths': absoluteImports,
      'file-layout': { rules: { 'types-last': typesLast } },
      'html-tree': { rules: { newline: htmlTreeNewline } },
    },
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-relative-import-paths/no-relative-import-paths': [
        'error',
        { allowSameFolder: false, rootDir: '.', prefix: '@' },
      ],
      'html-tree/newline': 'error',
      'file-layout/types-last': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      'no-restricted-syntax': ['error', importsFirst],
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'any', prev: 'import', next: 'import' },
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: ['block-like', 'function'], next: '*' },
        { blankLine: 'always', prev: '*', next: 'function' },
        { blankLine: 'always', prev: 'export', next: 'export' },
        { blankLine: 'always', prev: '*', next: ['case', 'default'] },
      ],
    },
  },
)
