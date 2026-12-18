# 安装与身份

Skill 只提供操作说明。检查 Node.js 24 及以上、`wlq --version` 和 `wlq --help`，命令别名为 `wuliuqi`。若尚未安装，在用户允许安装时使用项目维护者提供的本地包 `npm install -g ./wuliuqi-cli-0.1.0.tgz`。确认官方包已发布后也可用 `npm install -g @wuliuqi/cli`。不要用名称相近的包代替。

```sh
wlq whoami --json
wlq login
wlq login --configure
wlq login --device
```

默认后台为 `https://wuliuqi-admin.vercel.app`。用户指定其他可信后台时传入 `--server <后台根地址>`，本机开发可用 HTTP 回环地址。

- 本机运行 `wlq login`。请用户本人在浏览器登录并确认权限。同一账号与设备的有效授权可以自动复用。自动打开失败时使用 `--no-browser`，在同一台机器手动打开链接。不要索取密码、授权码或令牌。
- 远程终端用 `--device`。由本人核对设备、输入终端显示的用户码并勾选权限。不要记录或转发验证码。
- 用 `wlq whoami --json` 核对 origin、actor 和 permissions。遇到权限不足时说明所需权限，由本人使用 `wlq login --configure` 选择，或在后台「开放平台 → 授权设备」编辑。仅在用户明确要求读取成本价和绑定邮箱时使用 `--private`。改价、批量操作、删除仍需网页审批。
- 切换后台会替换本机会话。用户要求退出时运行 `wlq logout --json`。设备丢失时由本人在后台撤销。不要读取本地会话文件、索要管理员密码或闲鱼密钥。
