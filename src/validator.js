function isEmail(str) {
  return typeof str === 'string' && str.includes('@');
}

function isPositive(n) {
  return n > 0;
}

function isInRange(n, min, max) {
  return n >= min && n < max;
}

module.exports = { isEmail, isPositive, isInRange };
