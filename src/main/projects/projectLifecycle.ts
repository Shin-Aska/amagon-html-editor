export type LifecycleReason = "window-close" | "quit";

export type LifecycleRequest = {
  readonly requestId: string;
  readonly reason: LifecycleReason;
};

export type LifecycleResult = LifecycleRequest & {
  readonly proceed: boolean;
};

type LifecycleControllerOptions = {
  readonly send: (request: LifecycleRequest) => void;
  readonly closeWindow: () => void;
  readonly quit: () => void;
  readonly createRequestId: () => string;
  readonly timeoutMs?: number;
};

export type LifecycleController = {
  readonly request: (reason: LifecycleReason) => void;
  readonly finish: (result: LifecycleResult) => boolean;
  readonly canCloseWindow: () => boolean;
  readonly canQuit: () => boolean;
};

export type FocusableWindow = {
  readonly isMinimized: () => boolean;
  readonly restore: () => void;
  readonly focus: () => void;
};

export const focusSecondInstance = (window: FocusableWindow | null): void => {
  if (window === null) return;
  if (window.isMinimized()) window.restore();
  window.focus();
};

export const createLifecycleController = (
  options: LifecycleControllerOptions,
): LifecycleController => {
  let pending: LifecycleRequest | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let windowCloseAllowed = false;
  let quitAllowed = false;

  const clearRetryTimer = (): void => {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  };

  return {
    request(reason) {
      // A timeout permits a retry. The visible dialog may still be waiting for
      // input, so keep its ID valid until another request supersedes it.
      if (retryTimer !== null) return;
      pending = { requestId: options.createRequestId(), reason };
      try {
        retryTimer = setTimeout(() => { retryTimer = null; }, options.timeoutMs ?? 30_000);
        options.send(pending);
      } catch (error) {
        pending = null;
        clearRetryTimer();
        throw error;
      }
    },
    finish(result) {
      if (
        pending === null
        || pending.requestId !== result.requestId
        || pending.reason !== result.reason
      ) return false;
      pending = null;
      clearRetryTimer();
      if (!result.proceed) return true;
      if (result.reason === "quit") {
        quitAllowed = true;
        windowCloseAllowed = true;
        options.quit();
      } else {
        windowCloseAllowed = true;
        options.closeWindow();
      }
      return true;
    },
    canCloseWindow: () => windowCloseAllowed,
    canQuit: () => quitAllowed,
  };
};
