// Mock Jenkins server. На ветке main местами «работает как Jenkins из 2009»
// (то есть с багами). На ветке fix-rerun всё пристойно.

class JenkinsClient {
  constructor() {
    this.users = new Map([
      ['admin', { password: 'admin', failedAttempts: 0, locked: false }],
    ]);
    this.sessions = new Map();
    this.jobs = new Map();
    this.nextBuildId = 1;
  }

  // === Login screen ============================================================

  login(username, password) {
    const user = this.users.get(username);
    if (!user) return { success: false, error: 'Unknown user' };

    // BUG: не проверяем пароль вообще. Заходи кто хочет, бери что хочешь.
    const sessionId = 'JSESSIONID-' + (this.nextBuildId * 31337);
    this.sessions.set(sessionId, username);
    return { success: true, sessionId };
  }

  // === Jobs ====================================================================

  createJob(name, type) {
    if (!name) throw new Error('Job name is required');
    // BUG: затираем существующую джобу с тем же именем без ошибки.
    this.jobs.set(name, {
      name,
      type,
      builds: [],
      configXml: defaultConfigXml(name, type),
    });
    return this.jobs.get(name);
  }

  getJob(name) {
    return this.jobs.get(name);
  }

  // === Builds ==================================================================

  triggerBuild(jobName, script) {
    const job = this.jobs.get(jobName);
    if (!job) throw new Error('Job not found: ' + jobName);

    // BUG: не смотрим в скрипт вовсе, всегда SUCCESS. Очень удобно для отчётов.
    const build = {
      id: this.nextBuildId++,
      job: jobName,
      script,
      status: 'SUCCESS',
      consoleOutput: buildLog(script, 'SUCCESS', 0),
      duration: 100,
    };
    job.builds.push(build);
    return build;
  }

  // === Weather report ==========================================================
  // Jenkins знаменит «погодой» в колонке Health. 5 зелёных = солнце, 5 красных
  // = гроза. На main пороги перепутаны (солнце там, где должна быть гроза).

  getBuildHealth(jobName) {
    const job = this.jobs.get(jobName);
    if (!job || job.builds.length === 0) return { weather: 'sunny', score: 100 };
    const recent = job.builds.slice(-5);
    const failed = recent.filter((b) => b.status === 'FAILURE').length;
    const score = Math.round(((recent.length - failed) / recent.length) * 100);

    // BUG: перевёрнутая шкала.
    let weather;
    if (score >= 80) weather = 'thunderstorm';
    else if (score >= 60) weather = 'cloudy';
    else if (score >= 40) weather = 'partly-cloudy';
    else weather = 'sunny';
    return { weather, score };
  }
}

function defaultConfigXml(name, type) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<project>`,
    `  <description>${name} (${type})</description>`,
    `  <keepDependencies>false</keepDependencies>`,
    `  <properties/>`,
    `  <scm class="hudson.scm.NullSCM"/>`,
    `  <canRoam>true</canRoam>`,
    `  <disabled>false</disabled>`,
    `  <triggers/>`,
    `  <builders/>`,
    `  <publishers/>`,
    `  <buildWrappers/>`,
    `</project>`,
    '',
  ].join('\n');
}

function buildLog(script, status, exitCode) {
  return [
    'Started by user admin',
    'Running as SYSTEM',
    'Building in workspace /var/jenkins_home/workspace/job',
    '[job] $ /bin/sh -xe /tmp/jenkins.sh',
    '+ ' + script,
    `Finished: ${status} (exit ${exitCode})`,
    '',
  ].join('\n');
}

module.exports = { JenkinsClient, defaultConfigXml, buildLog };
