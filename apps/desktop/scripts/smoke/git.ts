// The git panel and diffs.
import { execFileSync } from "node:child_process";
import { access, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type Connection, evaluate } from "../cdp.ts";
import { poll } from "./app.ts";
import { CTRL, VIM_INSERT } from "./editor.ts";
import {
  clickElement,
  ENTER,
  ESCAPE,
  hover,
  type Key,
  press,
  SHIFT,
  type,
  waitFor,
} from "./page.ts";
import { DOCK } from "./panels.ts";

export const useGit = async (page: Connection, repo: string) => {
  const file = join(repo, "git-smoke.txt");
  const gitPanel = `(${DOCK}).querySelector('[aria-label="Git changes"]')`;
  const section = (name: string) =>
    `${gitPanel}.querySelector('[aria-label="${name}"]')`;
  const row = (name: string) =>
    `${section(name)}.querySelector('button[title="git-smoke.txt"]').closest(".row")`;
  const action = (name: string, label: string) =>
    label === "Discard"
      ? `(${row(name)}).querySelector('button[aria-label^="Discard "]')`
      : `(${row(name)}).querySelector('button[aria-label^="${label} "]')`;
  // A row's buttons show while the pointer is on it.
  const clickAction = async (section: string, label: string) => {
    await hover(page, row(section));
    await clickElement(page, action(section, label));
  };
  await writeFile(file, "git smoke\n");
  await waitFor(
    page,
    `(${section("Changes")})?.querySelector('button[title="git-smoke.txt"]')`,
  );
  await clickElement(
    page,
    `${section("Changes")}.querySelector('button[title="git-smoke.txt"]')`,
  );
  await waitFor(
    page,
    `[...(${DOCK}).querySelectorAll(".yaa-diff .cm-content")].some((line) => /git\\s+smoke/.test(line.textContent))`,
  );
  await press(page, ENTER);
  await waitFor(
    page,
    `document.activeElement?.closest(".yaa-diff .yaa-diff-new")`,
  );
  await press(page, VIM_INSERT);
  await type(page, "edited ");
  await press(page, ESCAPE);
  await press(page, { key: "s", code: "KeyS", keyCode: 83, modifiers: CTRL });
  await poll("the edited diff to be saved", async () =>
    (await readFile(file, "utf8")).startsWith("edited git smoke")
      ? true
      : undefined,
  );
  await clickAction("Changes", "Stage");
  await waitFor(
    page,
    `(${section("Staged changes")})?.querySelector('button[title="git-smoke.txt"]')`,
  );
  await clickAction("Staged changes", "Unstage");
  await waitFor(
    page,
    `(${section("Changes")})?.querySelector('button[title="git-smoke.txt"]')`,
  );
  await clickAction("Changes", "Discard");
  await clickElement(
    page,
    `[...${gitPanel}.querySelectorAll("button")].find((button) => button.textContent.trim() === "Discard" && !button.closest(".row"))`,
  );
  await poll("the discarded file to disappear", () =>
    access(file).then(
      () => undefined,
      () => true,
    ),
  );
  // The row of the discarded file goes before the next one is made, so the
  // wait below finds the new one.
  await waitFor(
    page,
    `!(${section("Changes")})?.querySelector('button[title="git-smoke.txt"]')`,
  );
  await writeFile(file, "ready to commit\n");
  await waitFor(
    page,
    `(${section("Changes")})?.querySelector('button[title="git-smoke.txt"]')`,
  );
  // By keys: Shift S stages and unstages the selected change, and focus
  // follows it.
  await evaluate(
    page,
    `void ${section("Changes")}.querySelector('button[title="git-smoke.txt"]').focus()`,
    z.undefined(),
  );
  const stage: Key = {
    key: "S",
    code: "KeyS",
    keyCode: 83,
    modifiers: SHIFT,
    text: "S",
  };
  for (const name of ["Staged changes", "Changes", "Staged changes"]) {
    await press(page, stage);
    await waitFor(
      page,
      `document.activeElement?.title === "git-smoke.txt" && (${section(name)})?.contains(document.activeElement)`,
    );
  }
  await clickElement(page, `${gitPanel}.querySelector("textarea")`);
  await type(page, "Git smoke");
  await clickElement(
    page,
    `[...${gitPanel}.querySelectorAll("button")].find((button) => button.textContent.trim() === "Commit 1 file")`,
  );
  await poll("the Git panel commit", async () =>
    execFileSync("git", ["-C", repo, "log", "-1", "--format=%s"], {
      encoding: "utf8",
    }).trim() === "Git smoke"
      ? true
      : undefined,
  );
  const deleted = join(repo, "deleted-smoke.txt");
  await writeFile(deleted, "original text\n");
  execFileSync("git", ["-C", repo, "add", "deleted-smoke.txt"]);
  execFileSync("git", ["-C", repo, "commit", "-m", "Deleted diff fixture"]);
  await rm(deleted);
  // The file shows as untracked between the write and the commit, so wait
  // for the row of its deletion; a slow git (Windows) leaves time to click
  // the untracked row before it goes.
  const deletedRow = `${section("Changes")}.querySelector('.deleted > button[title="deleted-smoke.txt"]')`;
  await waitFor(page, deletedRow);
  await clickElement(page, deletedRow);
  await waitFor(
    page,
    `[...(${DOCK}).querySelectorAll(".yaa-diff .cm-content")].some((line) => /original\\s+text/.test(line.textContent))`,
  );
  await press(page, ENTER);
  await waitFor(
    page,
    `document.activeElement?.closest(".yaa-diff .yaa-diff-new")`,
  );
  await press(page, VIM_INSERT);
  await type(page, "restored");
  await press(page, ESCAPE);
  await press(page, { key: "s", code: "KeyS", keyCode: 83, modifiers: CTRL });
  await poll("the deleted file to be recreated from its diff", async () =>
    (await readFile(deleted, "utf8")) === "restored" ? true : undefined,
  );
  // Closing a preview returns to the edited diff, not its disposed model.
  await writeFile(join(repo, "close-smoke.txt"), "close smoke\n");
  const closingRow = `${section("Changes")}.querySelector('button[title="close-smoke.txt"]')`;
  await clickElement(page, closingRow);
  await waitFor(
    page,
    `[...(${DOCK}).querySelectorAll(".yaa-diff .yaa-diff-new .cm-content")].some((line) => /close\\s+smoke/.test(line.textContent))`,
  );
  await press(page, ENTER);
  await waitFor(
    page,
    `document.activeElement?.closest(".yaa-diff .yaa-diff-new")`,
  );
  await clickElement(
    page,
    `(${DOCK}).querySelector('button[aria-label="Close close-smoke.txt"]')`,
  );
  await waitFor(
    page,
    `[...(${DOCK}).querySelectorAll(".yaa-diff .yaa-diff-new .cm-content")].some((line) => line.textContent.includes("restored"))`,
  );
  await rm(join(repo, "close-smoke.txt"));
};
