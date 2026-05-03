const { JenkinsClient } = require('../src/jenkins');
const { step, attachment, ContentType, epic, feature, severity, Severity } =
  require('allure-js-commons');

describe('Jenkins / Login screen', () => {
  let jenkins;
  beforeEach(() => { jenkins = new JenkinsClient(); });

  test('admin / admin opens the gates', async () => {
    await epic('Authentication');
    await feature('Login form');
    await severity(Severity.CRITICAL);

    let result;
    await step('Открыть /login и ввести admin / admin', async () => {
      result = jenkins.login('admin', 'admin');
    });
    await step('В ответе SUCCESS=true и выдан JSESSIONID', async () => {
      expect(result.success).toBe(true);
      expect(result.sessionId).toMatch(/^JSESSIONID-/);
    });
  });

  test('Unknown user gets the cold shoulder', async () => {
    await epic('Authentication');
    await feature('Login form');

    let result;
    await step('Логинимся под несуществующим юзером', async () => {
      result = jenkins.login('hacker', 'whatever');
    });
    await step('Получаем "Unknown user"', async () => {
      expect(result.success).toBe(false);
      expect(result.error).toBe('Unknown user');
    });
  });

  // На main: пароль вообще не проверяется. На fix-rerun: проверяется.
  test('Wrong password actually rejects (shocking, I know)', async () => {
    await epic('Authentication');
    await feature('Login form');
    await severity(Severity.BLOCKER);

    let result;
    await step('Вводим admin и пароль "guest"', async () => {
      result = jenkins.login('admin', 'guest');
    });
    await step('Должны получить отказ — пароль ведь неверный', async () => {
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid password');
    });
  });

  // На main: блокировки нет, можно подбирать пароль вечно.
  test('Five failed attempts triggers account lockdown', async () => {
    await epic('Authentication');
    await feature('Brute-force protection');
    await severity(Severity.BLOCKER);

    await step('Пять раз вводим неверный пароль', async () => {
      for (let i = 0; i < 5; i++) jenkins.login('admin', 'nope-' + i);
    });
    let result;
    await step('Шестая попытка — даже с правильным паролем — должна быть отбита', async () => {
      result = jenkins.login('admin', 'admin');
    });
    await step('Аккаунт залочен', async () => {
      expect(result.success).toBe(false);
      expect(result.error).toBe('Account locked');
    });
  });
});
