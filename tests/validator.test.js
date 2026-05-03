const { isEmail, isPositive, isInRange } = require('../src/validator');

describe('Validator', () => {
  test('isEmail: valid email is accepted', () => {
    expect(isEmail('user@example.com')).toBe(true);
  });

  test('isEmail: lone "@" is rejected', () => {
    expect(isEmail('@')).toBe(false);
  });

  test('isPositive: 5 is positive', () => {
    expect(isPositive(5)).toBe(true);
  });

  test('isPositive: -1 is not positive', () => {
    expect(isPositive(-1)).toBe(false);
  });

  test('isInRange: max boundary is inclusive', () => {
    expect(isInRange(10, 1, 10)).toBe(true);
  });
});
