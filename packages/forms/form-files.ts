// Every file of a form sits in forms/<form id>/, so the folder name tells which form a file belongs to.

/** Keys what `import.meta.glob` found by the id of the form each file belongs to, instead of by its path. */
export function indexFilesByFormId<FileContent>(
  /** What `import.meta.glob` returned, keyed by paths like `./forms/<form id>/meta.json`. */
  filesByPath: Record<string, FileContent>,
): Map<string, FileContent> {
  return new Map(Object.entries(filesByPath).map(([filePath, fileContent]) => [getFormId(filePath), fileContent]));
}

/** The folder name of a form, from the path of one of its files. */
function getFormId(
  /** A path like `./forms/<form id>/meta.json`. */
  filePath: string,
): string {
  const formId = filePath.split('/').at(2);
  if (formId == null || formId === '') throw new Error(`Not the path of a file in a form's folder: ${filePath}`);
  return formId;
}
