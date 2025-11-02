const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  // Allow transforming some ESM modules (pdf-parse uses pdfjs-dist which contains ESM syntax)
  transformIgnorePatterns: [
    // Ignore node_modules except pdf-parse and pdfjs-dist so Jest's transformer can process them
    "node_modules/(?!(pdf-parse|pdfjs-dist)/)"
  ],
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/**/*.d.ts",
    "!src/cli.ts", // CLI is tested separately
    "!src/index.ts", // Entry point
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "lcov", "html", "json-summary"],
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 60,
      lines: 70,
      statements: 70,
    },
  },
  testMatch: [
    "**/tests/**/*.test.ts",
    "**/?(*.)+(spec|test).ts",
  ],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"],
  verbose: true,
  testTimeout: 30000, // 30 seconds for integration tests
};