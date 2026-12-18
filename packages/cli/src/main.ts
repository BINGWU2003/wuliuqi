#!/usr/bin/env node
import { ApiError } from "@wuliuqi/api-client";
import { CliError } from "./auth";
import { execute } from "./commands";

const args = process.argv.slice(2);
const json = args.includes("--json");
try {
  const result = await execute(args);
  if (!json && result && typeof result === "object" && "help" in result)
    console.log(result.help);
  else if (
    !json &&
    result &&
    typeof result === "object" &&
    "loggedIn" in result
  )
    console.log("登录成功");
  else {
    if (!json && result && typeof result === "object" && "approval" in result)
      console.log("等待本人网页确认，尚未执行");
    console.log(JSON.stringify(result, null, json ? 0 : 2));
  }
} catch (e) {
  const err =
    e instanceof CliError
      ? e
      : e instanceof ApiError
        ? new CliError(
            e.code,
            e.message,
            e.status === 401 ||
              ["invalid_grant", "expired_token", "access_denied"].includes(
                e.code,
              )
              ? 3
              : e.status === 409
                ? 4
                : e.status === 400
                  ? 2
                  : 1,
          )
        : new CliError(
            "REQUEST_FAILED",
            "操作失败，请检查网络、后台地址与本地配置。写入结果不明时请先回查。",
            1,
          );
  if (json)
    console.log(JSON.stringify({ error: err.code, message: err.message }));
  else console.error(err.code + " · " + err.message);
  process.exitCode = err.exit;
}
