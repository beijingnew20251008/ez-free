# Web Service

个人自用的 WebSocket 服务，跑在 Enzonic Deploy 免费版的 server mode 上。
平台提供 HTTPS 域名和 TLS，这个程序只监听平台注入的 `PORT`。

## 部署步骤

1. 登录 https://deploy.enzonic.com ，新建项目。
2. 把本目录文件（`server.js`、`package.json`、`package-lock.json`）放进一个 GitHub 仓库并连接，
   或者在控制台用 zip / 文件夹上传（如果控制台提供该入口）。
   仓库建议设为私有；UUID 不在代码里，只在环境变量里。
3. 启动命令用 `npm start`（即 `node server.js`）。程序监听端口，构建日志应显示进入 server mode。
4. 在项目环境变量（Production）里设置：

   - `UUID`：你的节点 UUID，必填，不要发给别人
   - `NAME`：节点备注，可选，默认 `Enzonic-Deploy`
   - `PREFERRED_IPS`：优选 IP 列表，逗号分隔，可选，用于订阅输出
   - `SUB_TOKEN`：订阅口令，可选，设置后可访问 `/sub?token=你的口令` 获取订阅

   不要设置名为 `HOST` 的变量，Enzonic 已用它表示监听地址。

5. 部署完成后得到 `https://<项目名>.enzonic.dev`，浏览器打开 `/health` 应返回 `ok`。

## 客户端链接

把 `<域名>` 换成你的项目域名，导入 v2ray / Shadowrocket / Clash 等客户端：

```
vless://<UUID>@<域名>:443?encryption=none&security=tls&sni=<域名>&type=ws&host=<域名>&path=%2F%3Fed%3D2048#Enzonic-Deploy
```

优选 IP 版本：只把 `@` 后面的地址换成优选 IP，`sni` 和 `host` 保持你的域名不变，端口 443。

## 注意

- 免费版 server mode 闲置 15 分钟会休眠，第一次连接要等它唤醒，延迟会高一点。
- 目前 Deploy 只跑在美国，欧洲和亚洲还没上线，从国内延迟较高，适合当备用节点。
- UDP 只转发 DNS（53 端口），其他 UDP 不通，这是这类免费平台的限制。
- 免费版每月 150 GB 流量。
- 个人自用，不要公开分享链接，不要做开放代理，这也是 Enzonic 规则的要求。
