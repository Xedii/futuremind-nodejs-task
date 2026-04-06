export default {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: [
    'src/common/config/validate-env.ts',
    'src/common/http/**/*.ts',
    'src/health/health.service.ts',
    'src/images/presenters/**/*.ts',
    'src/images/services/**/*.ts',
  ],
  coverageDirectory: './coverage',
  coverageThreshold: {
    global: {
      statements: 90,
      branches: 65,
      functions: 95,
      lines: 90,
    },
  },
  moduleNameMapper: {
    '^src/(.*)$': '<rootDir>/src/$1',
  },
};
