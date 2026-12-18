# 安装与身份

Skill 只提供操作说明。检查 Node.js 24 及以上、`wlq --version` 和 `wlq --help`，命令别名为 `wuliuqi`。若尚未安装，在用户允许安装时使用项目维护者提供的本地包 `npm install -g ./wuliuqi-cli-0.1.0.tgz`。确认官方包已发布后也可用 `npm install -g @wuliuqi/cli`。不要用名称相近的包代替。

```sh
wlq auth status --json
wlq auth login --server https://admin.example.com --name workstation
wlq auth login --server https://admin.example.com --device
```

替换示例域名。使用可信的 HTTPS 管理后台根地址。本机开发可用 HTTP 回环地址。登录命令二选一。

- 本机浏览器会跳转到授权页。需要手动打开时加 `--no-browser`，保持终端运行并在同一台机器上完成验证。
- 无浏览器或远程终端用 `--device`。由本人在浏览器核对设备、输入终端显示的用户码并授权。不要记录或转发授权码和令牌。登录提示写入标准错误。
- 默认无需额外读取成本与邮箱。仅在确有业务需要时由用户选择授权。用 `auth status` 核对 origin、actor 和 privateRead。更换后台前注意当前设备会话将被替换。
- 用户要求退出时运行 `wlq auth logout --json`。设备丢失时本人可从后台「开放平台 → 授权设备」撤销。不要读取本地会话文件、索要管理员密码或闲鱼密钥。
