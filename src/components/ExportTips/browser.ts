import {strToU8, zipSync} from 'fflate';

export function downloadFile(fileName: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadMarkdown(fileName: string, markdown: string): void {
  downloadFile(fileName, markdown, 'text/markdown;charset=utf-8');
}

/** Zips the files of a skill into a folder named after the skill. */
export function downloadSkillZip(fileName: string, skillName: string, files: Record<string, string>): void {
  const entries = Object.fromEntries(
    Object.entries(files).map(([path, content]) => [`${skillName}/${path}`, strToU8(content)]),
  );
  downloadFile(fileName, zipSync(entries) as BlobPart, 'application/zip');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
