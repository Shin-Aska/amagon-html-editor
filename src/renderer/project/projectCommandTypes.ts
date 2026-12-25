import type {ProjectSnapshotResult} from "./projectSnapshot";
import type {
  AssetInfo,
  AssetMutationBridge,
  DirtyTransitionChoice,
  FontMutationBridge,
  MediaMutationBridge,
  MutationResult,
  MediaDownloadId,
  ProjectBridge,
  ProjectOperation,
  ProjectProgress,
  ProjectSession,
  RecentProjectId,
  WorkspaceGeneration,
} from "../../shared/projects/projectIpcContract";
import type { FontAsset, ProjectData } from "../store/types";
import type { UploadedAsset } from "../../shared/editor/files";
import type { McpBridge } from "../../shared/editor/tools";
import type {AssetMaintenanceBridge, AssetUsageReview, AssetCleanupResult, AssetCleanupUndoResult, BatchRepairResult} from '../../shared/projects/assetMaintenanceContract';

export type ProjectCommandMessage = {
  readonly tone: "error" | "info" | "success";
  readonly persistent?: boolean;
  readonly title: string;
  readonly detail: string;
  readonly locations: readonly string[];
};

export type ProjectCommandState = {
  readonly session: ProjectSession | null;
  readonly busy: ProjectOperation | null;
  readonly progress: ProjectProgress | null;
  readonly dirty: boolean;
  readonly message: ProjectCommandMessage | null;
};

export type ProjectCommandResult<T = undefined> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly canceled: boolean; readonly message: ProjectCommandMessage };

type SnapshotSource = {
  readonly project: ProjectData;
  readonly currentPageId: string | null;
  readonly blocks: ProjectData["pages"][number]["blocks"];
  readonly customCss: string;
};

export type AssetCommands = AssetMutationBridge & {
  readonly listPaths: (sessionId?: ProjectSession["sessionId"]) => Promise<readonly string[]>;
};

export type ProjectCommandDependencies = {
  readonly project: ProjectBridge;
  readonly assets: AssetCommands;
  readonly fonts: FontMutationBridge<FontAsset>;
  readonly mediaSearch: MediaMutationBridge;
  readonly importAsset?: McpBridge["importAsset"];
  readonly readProject: () => SnapshotSource;
  readonly clearDeletedMedia: (sessionId: ProjectSession["sessionId"], relativePath: string) => void;
  readonly installProject: (project: ProjectData, displayPath: string) => void;
  readonly closeProject: () => void;
  readonly markSaved: () => void;
  readonly markDirty: () => void;
  readonly subscribeRendererEdits: (listener: () => void) => () => void;
  readonly notify: (message: ProjectCommandMessage) => void;
  readonly prepareLegacyConversion?: (session: ProjectSession) => Promise<boolean>;
  readonly prepareAssetCleanup?: (session: ProjectSession) => Promise<boolean>;
  readonly maintenance?: AssetMaintenanceBridge;
  readonly setFonts?: (fonts: FontAsset[]) => void;
  readonly flushAndFindInvalidDraft?: () => string | undefined;
  readonly chooseDirtyTransition?: (invalidPage?: string) => DirtyTransitionChoice | Promise<DirtyTransitionChoice>;
};

export interface ProjectCommands {
  readonly state: ProjectCommandState;
  readonly workspaceGeneration: WorkspaceGeneration | null;
  readonly subscribe: (listener: () => void) => () => void;
  readonly openProject: () => Promise<ProjectCommandResult>;
  readonly openRecent: (recentId: RecentProjectId) => Promise<ProjectCommandResult>;
  readonly newProject: (request: { readonly name: string; readonly framework: string }) => Promise<ProjectCommandResult>;
  readonly save: () => Promise<ProjectCommandResult>;
  readonly saveAs: () => Promise<ProjectCommandResult>;
  readonly autosave: () => Promise<ProjectCommandResult>;
  readonly close: (choice?: DirtyTransitionChoice) => Promise<ProjectCommandResult>;
  readonly getRecent: ProjectBridge["getRecent"];
  readonly removeRecent: ProjectBridge["removeRecent"];
  readonly inspectConversion: () => Promise<ProjectSnapshotResult>;
  readonly reviewUnusedAssets: () => Promise<ProjectCommandResult>;
  readonly inspectUnusedAssets: () => Promise<AssetUsageReview>;
  readonly repairAssets: (paths: readonly string[]) => Promise<ProjectCommandResult<BatchRepairResult>>;
  readonly cleanupAssets: (keys: readonly string[]) => Promise<ProjectCommandResult<AssetCleanupResult>>;
  readonly undoAssetCleanup: () => Promise<ProjectCommandResult<AssetCleanupUndoResult>>;
  readonly hasAssetCleanup: () => boolean;
  readonly repairAsset: (relativePath: string) => Promise<ProjectCommandResult<AssetInfo>>;
  readonly selectImages: () => Promise<ProjectCommandResult<readonly AssetInfo[]>>;
  readonly selectSingleImage: () => Promise<ProjectCommandResult<AssetInfo>>;
  readonly selectVideos: () => Promise<ProjectCommandResult<readonly AssetInfo[]>>;
  readonly deleteAsset: (relativePath: string) => Promise<ProjectCommandResult<null>>;
  readonly importFonts: () => Promise<ProjectCommandResult<readonly FontAsset[]>>;
  readonly importAsset: (file: UploadedAsset) => Promise<ProjectCommandResult<{ relativePath: string; font?: FontAsset }>>;
  readonly copySystemFont: (familyName: string) => Promise<ProjectCommandResult<readonly FontAsset[]>>;
  readonly downloadGoogleFont: (family: string, variants: readonly { readonly weight: string; readonly style: string }[]) => Promise<ProjectCommandResult<readonly FontAsset[]>>;
  readonly deleteFont: (relativePath: string) => Promise<ProjectCommandResult<null>>;
  readonly downloadMedia: (downloadId: MediaDownloadId) => Promise<ProjectCommandResult<AssetInfo>>;
  readonly dispose: () => void;
}

export type MutationPerformer<T> = (
  sessionId: ProjectSession["sessionId"],
) => Promise<MutationResult<T>>;
