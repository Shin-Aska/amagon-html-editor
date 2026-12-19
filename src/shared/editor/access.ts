export const accessModes = ["read", "review", "yolo"] as const;
export type AccessMode = typeof accessModes[number];

export const accessLabels: Record<AccessMode, string> = {
  read: "Read only",
  review: "Review edits",
  yolo: "YOLO mode",
};
