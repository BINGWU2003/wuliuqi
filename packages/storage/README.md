# @wuliuqi/storage

腾讯云 COS 对象存储封装，提供服务端上传（`uploadToCos`）和限定单对象 key 的 STS 临时上传凭证签发（`createUploadCredential`），统一抛出 `StorageError`。

## 默认限制

- 允许类型：`image/jpeg`、`image/png`、`image/gif`、`image/webp`（可按需传入 `allowedTypes` / `maxSize` 覆盖）。
- 最大文件体积：10 MiB；临时上传凭证有效期：900 秒；目录前缀自动规范化并禁止 `..`。

## 环境变量

```env
COS_SECRET_ID="your-secret-id"
COS_SECRET_KEY="your-secret-key"
COS_BUCKET="your-bucket"
COS_REGION="ap-guangzhou"
# 可选：优先用于拼接公开访问 URL，未设置时使用 COS 默认域名
COS_PUBLIC_BASE_URL="https://cdn.example.com"
```

## 常用命令

```sh
pnpm --filter @wuliuqi/storage check-types
```
