const { add, subtract, multiply, divide } = require('../src/calculator');

describe('Calculator', () => {
  test('add: 2 + 3 = 5', () => {
    expect(add(2, 3)).toBe(5);
  });

  test('subtract: 10 - 4 = 6', () => {
    expect(subtract(10, 4)).toBe(6);
  });

  test('multiply: 4 * 5 = 20', () => {
    expect(multiply(4, 5)).toBe(20);
  });

  test('divide: 20 / 4 = 5', () => {
    expect(divide(20, 4)).toBe(5);
  });

  test('divide by zero should throw', () => {
    expect(() => divide(10, 0)).toThrow('Division by zero');
  });
});
