import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";

/**
 * Saving a file where the owner chooses. The only file that reaches the dialog and file plugins. The app
 * may write nowhere else: choosing a place in the dialog is what allows writing that one file.
 */
export const saveFile = {
  /** Asks where to save. Null when the owner cancels. */
  choosePlace: (name: string, type: { name: string; extensions: string[] }): Promise<string | null> => save({ defaultPath: name, filters: [type] }),
  write: (path: string, contents: string): Promise<void> => writeTextFile(path, contents),
};
