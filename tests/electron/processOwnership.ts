import { execFile } from "node:child_process";
import path from "node:path";

export type ProcessIdentity = {
  readonly commandLine: string;
  readonly creationTime: string;
  readonly executablePath: string;
  readonly name: string;
  readonly parentPid?: number;
  readonly pid: number;
};

const processCommandTimeoutMs = 15_000;

const runWindowsCommand = async (file: string, args: readonly string[]): Promise<string> => await new Promise((resolve, reject) => {
  execFile(file, args, { timeout: processCommandTimeoutMs, windowsHide: true }, (error, stdout) => {
    if (error !== null) {
      reject(error);
      return;
    }
    resolve(stdout);
  });
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isProcessIdentity = (value: unknown): value is ProcessIdentity => isRecord(value)
  && typeof value["pid"] === "number"
  && Number.isSafeInteger(value["pid"])
  && value["pid"] > 0
  && (value["parentPid"] === undefined || Number.isSafeInteger(value["parentPid"]))
  && typeof value["creationTime"] === "string"
  && typeof value["executablePath"] === "string"
  && typeof value["name"] === "string"
  && typeof value["commandLine"] === "string";

const parseProcessIdentities = (output: string): readonly ProcessIdentity[] => {
  const parsed: unknown = JSON.parse(output);
  const candidates = Array.isArray(parsed) ? parsed : [parsed];
  return candidates.filter(isProcessIdentity);
};

export const processIdentityFilter = (processIds: readonly number[]): string => {
  if (!processIds.length || processIds.some(pid => !Number.isSafeInteger(pid) || pid <= 0)) throw new TypeError('Process lookups require positive integer PIDs');
  return [...new Set(processIds)].sort((left, right) => left - right).map(pid => `ProcessId = ${pid}`).join(' OR ');
};

const readProcessSnapshot = async (filter: string): Promise<readonly ProcessIdentity[]> => {
  if (process.platform !== "win32") return [];
  const script = [
    `$filter = "${filter}"`,
    "$records = @(Get-CimInstance Win32_Process -Filter $filter -Property ProcessId,ParentProcessId,CreationDate,ExecutablePath,Name,CommandLine | ForEach-Object { [PSCustomObject]@{ pid = [int]$_.ProcessId; parentPid = [int]$_.ParentProcessId; creationTime = $_.CreationDate.ToFileTimeUtc().ToString(); executablePath = $_.ExecutablePath; name = $_.Name; commandLine = $_.CommandLine } })",
    "if ($records.Count -eq 0) { '[]' } else { $records | ConvertTo-Json -Compress }",
  ].join("; ");
  return parseProcessIdentities(await runWindowsCommand("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script]));
};

const readProcessIdentities = async (processIds: readonly number[]): Promise<readonly ProcessIdentity[]> =>
  processIds.length === 0 ? [] : readProcessSnapshot(processIdentityFilter(processIds));

export const isSameCapturedProcess = (captured: ProcessIdentity, current: ProcessIdentity): boolean => (
  captured.pid === current.pid
  && captured.parentPid === current.parentPid
  && captured.creationTime === current.creationTime
  && captured.executablePath === current.executablePath
  && captured.name === current.name
  && captured.commandLine === current.commandLine
);

export const normalizeUserDataDir = (profilePath: string): string => path.win32
  .normalize(profilePath.trim())
  .replace(/[\\/]$/, "")
  .toLocaleLowerCase();

const readUserDataDir = (commandLine: string): string | undefined => {
  const match = /(?:^|[\s"]+)--user-data-dir=(?:"([^"]*)"|([^\s"]+))/i.exec(commandLine);
  const value = match?.[1] ?? match?.[2];
  return value === undefined ? undefined : normalizeUserDataDir(value);
};

export const isExactProfileOwner = (process: ProcessIdentity, profilePath: string): boolean => (
  process.name.toLocaleLowerCase() === "electron.exe"
  && readUserDataDir(process.commandLine) === normalizeUserDataDir(profilePath)
);

const hasExactArgument = (commandLine: string, name: string, expected: string): boolean => {
  const expression = new RegExp(`(?:^|[\\s"]+)${name}=(?:"([^"]*)"|([^\\s"]+))`, "i");
  const match = expression.exec(commandLine);
  return (match?.[1] ?? match?.[2]) === expected;
};

export const isTrustedMainProcess = (process: ProcessIdentity, profilePath: string, launchToken: string): boolean => (
  isExactProfileOwner(process, profilePath)
  && hasExactArgument(process.commandLine, "--amagon-e2e-token", launchToken)
);

export const selectLiveCapturedProcesses = (
  captured: readonly ProcessIdentity[],
  current: readonly ProcessIdentity[],
): readonly ProcessIdentity[] => captured.flatMap((expected) => {
  const candidate = current.find((process) => process.pid === expected.pid);
  return candidate !== undefined && isSameCapturedProcess(expected, candidate) ? [candidate] : [];
});

export const canTerminateCapturedProcess = (
  captured: ProcessIdentity,
  current: ProcessIdentity,
  profilePath: string,
): boolean => isSameCapturedProcess(captured, current) && isExactProfileOwner(current, profilePath);

export const canTerminateCapturedDescendant = (
  captured: ProcessIdentity,
  current: ProcessIdentity,
): boolean => isSameCapturedProcess(captured, current);

// Windows keeps the original parent PID when a parent exits. Its number
// may be reused by a later Electron launch. Check each edge in one snapshot
// and compare FILETIMEs without losing precision to JavaScript numbers.
export const selectOwnedProcessTree = (
  rootProcessId: number,
  profilePath: string,
  launchToken: string,
  snapshot: readonly ProcessIdentity[],
): readonly ProcessIdentity[] => {
  const root = snapshot.find(process => process.pid === rootProcessId);
  if (!root || !isTrustedMainProcess(root, profilePath, launchToken) || !/^\d+$/.test(root.creationTime)) return [];
  const owned = [root];
  const seen = new Set([root.pid]);
  for (const parent of owned) {
    if (parent.name.toLowerCase() !== "electron.exe") continue;
    for (const child of snapshot) {
      if (child.parentPid !== parent.pid || seen.has(child.pid)) continue;
      if (!/^\d+$/.test(child.creationTime) || BigInt(child.creationTime) <= BigInt(parent.creationTime)) continue;
      const electron = child.name.toLowerCase() === "electron.exe"
        && child.executablePath.toLowerCase() === root.executablePath.toLowerCase();
      // The desktop Google Fonts transport launches curl directly.
      const fontDownload = parent === root && child.name.toLowerCase() === "curl.exe"
        && path.win32.basename(child.executablePath).toLowerCase() === "curl.exe"
        && /(?:^|\s)--url\s+"?https:\/\/fonts\.(?:googleapis|gstatic)\.com\//i.test(child.commandLine);
      if (!electron && !fontDownload) continue;
      seen.add(child.pid);
      owned.push(child);
    }
  }
  return owned;
};

export const captureProcessTree = async (
  rootProcessId: number,
  profilePath: string,
  launchToken: string,
): Promise<readonly ProcessIdentity[]> => {
  if (!Number.isSafeInteger(rootProcessId) || rootProcessId <= 0) return [];
  const records = await readProcessSnapshot(
    `Name = 'electron.exe' OR (Name = 'curl.exe' AND ParentProcessId = ${rootProcessId})`,
  );
  return selectOwnedProcessTree(rootProcessId, profilePath, launchToken, records);
};

export const readLiveCapturedProcesses = async (
  captured: readonly ProcessIdentity[],
): Promise<readonly ProcessIdentity[]> => selectLiveCapturedProcesses(
  captured,
  await readProcessIdentities(captured.map((process) => process.pid)),
);

export const terminateCapturedProcessTree = async (
  captured: readonly ProcessIdentity[],
  profilePath: string,
): Promise<void> => {
  const root = captured[0];
  if (!root || !isExactProfileOwner(root, profilePath)) return;
  // Never delegate tree traversal to taskkill. Only use verified identities
  // from the test launch and recheck each one immediately before cleanup.
  for (const expected of await readLiveCapturedProcesses(captured)) await terminateProcess(expected);
};

const terminateProcess = async (captured: ProcessIdentity): Promise<void> => {
  const current = (await readProcessIdentities([captured.pid]))[0];
  if (current === undefined || !canTerminateCapturedDescendant(captured, current)) return;
  try {
    await runWindowsCommand("taskkill.exe", ["/PID", String(captured.pid), "/F"]);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const remaining = await readLiveCapturedProcesses([captured]);
    if (remaining.length > 0) {
      throw new Error(`taskkill failed while captured Electron process ${captured.pid} remains live: ${error.message}`);
    }
  }
};
