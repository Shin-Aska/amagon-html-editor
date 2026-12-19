import assert from "node:assert/strict";
import test from "node:test";
import {
  canTerminateCapturedDescendant,
  canTerminateCapturedProcess,
  isExactProfileOwner,
  isTrustedMainProcess,
  normalizeUserDataDir,
  selectLiveCapturedProcesses,
  selectOwnedProcessTree,
  processIdentityFilter,
  type ProcessIdentity,
} from "./processOwnership";

const profilePath = "C:\\Users\\Orill\\AppData\\Local\\Temp\\amagon-e2e-reuse\\profile";

const capturedElectron: ProcessIdentity = {
  commandLine: `electron.exe --user-data-dir=${profilePath}`,
  creationTime: "134018632000000000",
  executablePath: "C:\\Development\\hoarses-html-editor\\node_modules\\electron\\dist\\electron.exe",
  name: "electron.exe",
  pid: 19724,
};

const main = {
  ...capturedElectron,
  commandLine: `${capturedElectron.commandLine} --amagon-e2e-token=our-test`,
};
const renderer = {
  ...capturedElectron,
  pid: 100,
  parentPid: main.pid,
  commandLine: "electron.exe --type=renderer",
  creationTime: "134018632000000002",
};
const capture = (...processes: ProcessIdentity[]) =>
  selectOwnedProcessTree(main.pid, profilePath, "our-test", processes);

test("a snapshot without the test's original main process grants no cleanup authority", () => {
  assert.deepEqual(capture(renderer), []);
  assert.deepEqual(capture(capturedElectron, renderer), []);
  assert.deepEqual(capture({ ...main, creationTime: "" }, renderer), []);
});

test("a reused parent PID cannot claim an older process or its newer descendants", () => {
  const oldChild = { ...renderer, creationTime: "134018631999999999" };
  const grandchild = { ...renderer, pid: 101, parentPid: oldChild.pid, creationTime: "134018632000000009" };
  assert.deepEqual(capture(main, oldChild, grandchild), [main]);
  assert.deepEqual(capture(main, { ...oldChild, creationTime: main.creationTime }), [main]);
  assert.deepEqual(capture(main, { ...oldChild, creationTime: "unknown" }), [main]);
});

test("capture checks creation order at every generation, even with adjacent FILETIMEs", () => {
  const older = { ...renderer, pid: 101, parentPid: renderer.pid, creationTime: "134018632000000001" };
  const newer = { ...older, pid: 102, creationTime: "134018632000000003" };
  assert.deepEqual(capture(newer, older, renderer, main), [main, renderer, newer]);
  assert.deepEqual(selectLiveCapturedProcesses([newer], [{ ...newer, parentPid: 999 }]), []);
});

test("only this Electron binary and its direct font download helper belong to the test", () => {
  const otherElectron = { ...renderer, pid: 101, executablePath: "C:\\another-app\\electron.exe" };
  const systemProcess = { ...renderer, pid: 102, name: "system.exe", executablePath: "C:\\Windows\\system.exe" };
  const curl = {
    ...renderer, pid: 103, name: "curl.exe", executablePath: "C:\\Windows\\System32\\curl.exe",
    commandLine: "curl.exe --url https://fonts.googleapis.com/css2?family=Rubik",
  };
  const indirect = { ...curl, pid: 104, parentPid: renderer.pid, creationTime: "134018632000000004" };
  const unrelated = { ...curl, pid: 105, commandLine: "curl.exe --url https://example.org/" };
  assert.deepEqual(capture(main, renderer, systemProcess, otherElectron, curl, indirect, unrelated), [main, renderer, curl]);
});

test('process identity queries request exact PIDs and reject invalid filters', () => {
  assert.equal(processIdentityFilter([42, 7, 42]), 'ProcessId = 7 OR ProcessId = 42');
  for (const values of [[], [0], [-1], [1.5], [Number.POSITIVE_INFINITY], [Number.MAX_SAFE_INTEGER + 1]]) {
    assert.throws(() => processIdentityFilter(values), /positive integer PIDs/);
  }
});

const reusedDiscordProcess: ProcessIdentity = {
  commandLine: "DiscordSystemHelper.exe --type=utility",
  creationTime: "134018633000000000",
  executablePath: "C:\\Users\\Orill\\AppData\\Local\\Discord\\app.exe",
  name: "DiscordSystemHelper.exe",
  pid: 19724,
};

test("reused PID is treated as exited and is never eligible for Electron termination", () => {
  assert.deepEqual(selectLiveCapturedProcesses([capturedElectron], [reusedDiscordProcess]), []);
  assert.equal(canTerminateCapturedProcess(capturedElectron, reusedDiscordProcess, profilePath), false);
});

test("executable mismatch is treated as a different process despite matching PID metadata", () => {
  const wrongExecutable: ProcessIdentity = {
    ...capturedElectron,
    executablePath: "C:\\Users\\Orill\\AppData\\Local\\Discord\\DiscordSystemHelper.exe",
  };
  assert.deepEqual(selectLiveCapturedProcesses([capturedElectron], [wrongExecutable]), []);
  assert.equal(canTerminateCapturedProcess(capturedElectron, wrongExecutable, profilePath), false);
});

test("user-data-dir ownership requires an exactly normalized profile path", () => {
  const prefixedProfile = `${profilePath}-other`;
  const profileSuperset: ProcessIdentity = {
    ...capturedElectron,
    commandLine: `electron.exe --user-data-dir="${prefixedProfile}"`,
  };
  assert.equal(isExactProfileOwner(profileSuperset, profilePath), false);
  assert.equal(normalizeUserDataDir("C:/Users/Orill/AppData/Local/Temp/amagon-e2e-reuse/profile/"), normalizeUserDataDir(profilePath));
});

test("whole-argument quotes identify the trusted main and reject the Playwright cmd wrapper", () => {
  const token = "e2e-token";
  const trustedMain: ProcessIdentity = {
    ...capturedElectron,
    commandLine: `electron.exe "--user-data-dir=${profilePath}" "--amagon-e2e-token=${token}"`,
  };
  const wrapper: ProcessIdentity = {
    ...trustedMain,
    executablePath: "C:\\Windows\\System32\\cmd.exe",
    name: "cmd.exe",
  };
  assert.equal(isExactProfileOwner(trustedMain, profilePath), true);
  assert.equal(isTrustedMainProcess(wrapper, profilePath, token), false);
  assert.equal(isTrustedMainProcess(trustedMain, profilePath, token), true);
  assert.equal(isTrustedMainProcess(trustedMain, profilePath, "different-token"), false);
});

test("an exact captured descendant remains terminable after the trusted main exits", () => {
  // Given: a non-Electron subprocess captured while it was descended from the trusted main.
  const capturedChild: ProcessIdentity = {
    commandLine: "curl.exe --max-time 30 https://fonts.googleapis.com/css2?family=Rubik",
    creationTime: "134330131825011440",
    executablePath: "C:\\Program Files\\Git\\mingw64\\bin\\curl.exe",
    name: "curl.exe",
    pid: 50_800,
  };

  // When: the trusted main has exited but the exact same captured child remains.
  const canTerminate = canTerminateCapturedDescendant(capturedChild, capturedChild);

  // Then: exact capture identity retains teardown authority without relying on Electron-only arguments.
  assert.equal(canTerminate, true);
});
