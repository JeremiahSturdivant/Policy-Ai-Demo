import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const home = process.env.CARGO_HOME || join(homedir(), ".cargo");
const binary = join(home, "bin", process.platform === "win32" ? "cargo.exe" : "cargo");
const cmd = existsSync(binary) ? binary : "cargo";
const commands = {
  build: [["build", "--locked", "--release", "--target", "wasm32-unknown-unknown"]],
  check: [
    ["fmt", "--check"],
    ["clippy", "--all-targets", "--locked", "--", "-D", "warnings"],
  ],
  test: [["test", "--locked"]],
};
for (const args of commands[process.argv[2]]) {
  const result = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, CARGO_TARGET_DIR: "target" },
  });
  if (result.error)
    console.error(
      "Install Rust and run rustup target add wasm32-unknown-unknown.",
      result.error.message,
    );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
