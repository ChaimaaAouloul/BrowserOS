import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';

export default ts.config(...ts.configs.recommended, {
  plugins: { 'react-hooks': hooks },
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
    '@typescript-eslint/no-unused-expressions': 'off',
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
  },
});
