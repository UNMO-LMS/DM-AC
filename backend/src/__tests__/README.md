# Quality Control Module - Test Examples

This directory contains comprehensive test examples for the Quality Control module.

## Test Files

- `qualityController.test.ts` - Complete test suite for the Quality Controller

## Setup

### Install Dependencies

```bash
npm install --save-dev jest @types/jest ts-jest
```

### Run Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run only quality control tests
npm run test:quality
```

## Test Coverage

The test suite covers:

1. **Create Inspection**
   - Successful creation
   - Missing required fields validation
   - Creation with related purchase order
   - Checklist items, tests, and NCR handling

2. **Get All Inspections**
   - Fetching all inspections
   - Filtering by status
   - Error handling

3. **Get Inspection By ID**
   - Finding existing inspection
   - 404 for non-existent inspection

4. **Update Inspection**
   - Successful update
   - 404 for non-existent inspection

5. **Delete Inspection**
   - Successful deletion
   - 404 for non-existent inspection

6. **Approve Inspection**
   - Status change to "Passed"
   - Setting completion date

7. **Reject Inspection**
   - Status change to "Failed"
   - Setting completion date

8. **Inspection Summary**
   - Statistics calculation
   - Pass rate calculation

9. **Get Inspections By Purchase Order**
   - Filtering by related PO

## Example Test Structure

```typescript
describe("Feature Name", () => {
  it("should do something successfully", async () => {
    // Arrange - Setup test data
    // Act - Execute the function
    // Assert - Verify the results
  });
});
```

## Mocking

Tests use Jest mocks to:
- Mock TypeORM repositories
- Mock database operations
- Mock external dependencies

## Running Specific Tests

```bash
# Run tests matching a pattern
npm test -- --testNamePattern="createInspection"

# Run tests in a specific file
npm test -- qualityController.test.ts

# Run tests with verbose output
npm test -- --verbose
```

## Best Practices

1. **Arrange-Act-Assert Pattern**: Structure tests clearly
2. **One Assertion Per Test**: Keep tests focused
3. **Descriptive Names**: Use clear test descriptions
4. **Mock External Dependencies**: Don't hit real database
5. **Test Edge Cases**: Include error scenarios
6. **Clean Up**: Use beforeEach/afterEach for setup/teardown

