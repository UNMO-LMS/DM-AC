// Test setup file
import "reflect-metadata";
import { jest } from "@jest/globals";

// Mock TypeORM DataSource (skip for live DB integration tests)
const liveDbIntegration =
  process.env.DIMENSIONAL_DB_INTEGRATION === "1" || process.env.DIMENSIONAL_API_INTEGRATION === "1";
if (!liveDbIntegration) {
  jest.mock("../config/data-source", () => ({
    AppDataSource: {
      getRepository: jest.fn(),
      initialize: jest.fn(),
      destroy: jest.fn(),
    },
  }));
}

// Global test utilities
global.console = {
  ...console,
  // Suppress console.log in tests unless needed
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

