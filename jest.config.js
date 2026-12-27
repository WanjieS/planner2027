// The rules of the app live in src/lib as plain TypeScript, so they are tested in Node without a phone.
module.exports = { testEnvironment: 'node', testMatch: ['**/__tests__/**/*.test.ts'], transformIgnorePatterns: ['node_modules/(?!@noble/)'] };
