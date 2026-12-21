export function generateApiReference(): string;
export function assembleGuide(opts?: { write?: boolean }): {
  full: string;
  chapters: Array<{ file: string; num: number; title: string; anchor: string; md: string }>;
};
