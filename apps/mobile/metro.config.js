// Metro config for use inside the pnpm monorepo.
// Lets Metro resolve the workspace packages (@footconnect/*) from the repo root.
// See: https://docs.expo.dev/guides/monorepos/
const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
// Stopping Expo on Windows can interrupt an in-place file map rewrite.
// Keep the startup snapshot and let Metro reconcile changes on the next run.
if (process.platform === "win32") {
  config.watcher.unstable_autoSaveCache = { enabled: false };
}

// Skip nested checkouts and Rust build output from the dashboard running alongside Expo.
// The crawler uses native paths, but the Windows watcher tests forward slashes.
const escapedRoot = workspaceRoot
  .split(path.sep)
  .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join(String.raw`[\\/]`);
config.resolver.blockList = [
  ...config.resolver.blockList,
  new RegExp(
    String.raw`^${escapedRoot}[\\/](?:\.worktrees|\.claude[\\/]worktrees|apps[\\/]desktop[\\/]src-tauri[\\/]target)(?:[\\/]|$)`,
  ),
];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
// NOTE: pnpm uses isolated, symlinked node_modules, so Metro must keep
// hierarchical lookup enabled to resolve a package's nested dependencies
// (e.g. expo -> expo-modules-core). Do NOT set disableHierarchicalLookup here.

// Uniwind must be the outermost wrapper. Both paths are relative to this folder.
module.exports = withUniwindConfig(config, {
  cssEntryFile: "./global.css",
  dtsFile: "./uniwind-types.d.ts",
});
