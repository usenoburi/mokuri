import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { defaultDatabasePath, legacyDatabasePaths, migrateLegacyData } from "./store.ts";

describe("data location", () => {
  it("uses the Mokuri folder and keeps the old override variables working", () => {
    const xdg = { XDG_DATA_HOME: "/data" };
    expect(defaultDatabasePath(xdg, "linux")).toBe("/data/mokuri/mokuri.db");
    expect(legacyDatabasePaths(xdg, "linux")).toEqual([
      "/data/kobo/kobo.db",
      "/data/noburi/noburi.db",
    ]);
    expect(defaultDatabasePath({ NOBURI_DATA_DIR: "/x" }, "linux")).toBe("/x/mokuri.db");
    expect(defaultDatabasePath({ KOBO_DATA_DIR: "/k" }, "linux")).toBe("/k/mokuri.db");
    expect(defaultDatabasePath({ MOKURI_DATA_DIR: "/y", NOBURI_DATA_DIR: "/x" }, "linux")).toBe(
      "/y/mokuri.db",
    );
  });
});

describe("migrateLegacyData", () => {
  it("moves a Kōbō install to the Mokuri folder", () => {
    const root = mkdtempSync(join(tmpdir(), "mokuri-migrate-"));
    const legacy = join(root, "kobo", "kobo.db");
    mkdirSync(join(root, "kobo"), { recursive: true });
    writeFileSync(legacy, "db");
    const target = join(root, "mokuri", "mokuri.db");

    expect(migrateLegacyData(target, legacy)).toBe(true);
    expect(readFileSync(target, "utf8")).toBe("db");
    expect(existsSync(join(root, "kobo"))).toBe(false);
  });

  it("moves the Noburi folder, clones included, and renames the database", () => {
    const root = mkdtempSync(join(tmpdir(), "mokuri-migrate-"));
    const legacy = join(root, "noburi", "noburi.db");
    mkdirSync(join(root, "noburi", "repos", "owner-repo"), { recursive: true });
    writeFileSync(legacy, "db");
    writeFileSync(`${legacy}-wal`, "wal");
    const target = join(root, "mokuri", "mokuri.db");

    expect(migrateLegacyData(target, legacy)).toBe(true);
    expect(readFileSync(target, "utf8")).toBe("db");
    expect(readFileSync(`${target}-wal`, "utf8")).toBe("wal");
    expect(existsSync(join(root, "mokuri", "repos", "owner-repo"))).toBe(true);
    expect(existsSync(join(root, "noburi"))).toBe(false);
  });

  it("renames the database in place when both live in the same folder", () => {
    const root = mkdtempSync(join(tmpdir(), "mokuri-migrate-"));
    writeFileSync(join(root, "noburi.db"), "db");
    expect(migrateLegacyData(join(root, "mokuri.db"), join(root, "noburi.db"))).toBe(true);
    expect(existsSync(join(root, "noburi.db"))).toBe(false);
  });

  it("never touches an existing Mokuri database", () => {
    const root = mkdtempSync(join(tmpdir(), "mokuri-migrate-"));
    mkdirSync(join(root, "noburi"));
    mkdirSync(join(root, "mokuri"));
    writeFileSync(join(root, "noburi", "noburi.db"), "old");
    writeFileSync(join(root, "mokuri", "mokuri.db"), "new");
    expect(
      migrateLegacyData(join(root, "mokuri", "mokuri.db"), join(root, "noburi", "noburi.db")),
    ).toBe(false);
    expect(readFileSync(join(root, "mokuri", "mokuri.db"), "utf8")).toBe("new");
    expect(existsSync(join(root, "noburi", "noburi.db"))).toBe(true);
  });
});
