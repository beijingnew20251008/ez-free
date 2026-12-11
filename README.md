# Web Service

个人自用的 VLESS over WebSocket 服务，跑在 Enzonic Deploy 免费版的 server mode 上。
平台提供 HTTPS 域名和 TLS，Cloudflare 是 Enzonic 自己的账号提供的 DNS / TLS / 网络路径，
不需要自己注册 Cloudflare，也不需要 Tunnel Token。
这个程序只监听平台分配的端口，端口读法是 `SERVER_PORT` 优先，其次 `PORT`，都没有时用 3000。

## 部署步骤

1. 登录 https://deploy.enzonic.com ，新建项目。
2. 把本目录文件解压后放到一个 GitHub 仓库的根目录，再在 Deploy 里连接这个仓库。
   不要把 zip 本身放进仓库，Deploy 读的是仓库里的文件，找不到 `package.json` 就识别不出应用。
   仓库根目录应该是这样，不要多套一层文件夹：

   ```
   server.js
   package.json
   package-lock.json
   README.md
   ```

   仓库建议设为私有，项目名和仓库名用中性名字加随机后缀。
   UUID、秘密路径等真实值不要写进代码或 README，只放在环境变量里。

3. 构建设置保持自动识别即可：Node.js、Server 模式、启动命令 `node server.js`、
   根目录 `./`、分支 `main`，Install / Build command 留空。
4. 在项目环境变量（Production）里设置，见下一节。
5. 点部署，等状态变成 Ready / Current production。
6. 浏览器打开 `https://<项目名>.enzonic.dev/health`，返回 `ok` 说明服务活了。
   如果刚部署完或休眠后第一次访问返回 503 `NO_CAPACITY` / 502，先不要急着改代码：
   实测冷启动时第一次请求可能等约 20 秒后返回 503，紧接着重试就能返回 `ok`，
   热起来之后响应约 1 秒以内。先打开 `/health` 把实例叫醒，再连客户端；
   客户端第一次连接失败时重连一次。持续几分钟一直 503 时，再看 Logs 里有没有
   `Listening on 0.0.0.0:<端口>` 和 `Env port vars:` 两行，以及 Deployments 状态是否 Ready。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `UUID` | 是 | 节点 UUID，自己生成一个，不要发给别人，它相当于节点密码 |
| `SUB_PATH` | 推荐 | 秘密路径，访问它就能看到全部节点链接。只写你想要的那段即可，斜杠加不加都行，例如 `s-<一串随机字符>`。只用字母、数字、`-`、`_`，越长越随机越安全，不要用 `sub`、`admin` 这类能猜到的词 |
| `PREFERRED_IPS` | 可选 | Cloudflare 优选 IP 列表，逗号分隔，会出现在订阅页面里 |
| `SUB_TOKEN` | 可选 | 旧的订阅口令方式，设置后可访问 `/sub?token=<口令>`。用了 `SUB_PATH` 就不用再设这个 |
| `NAME` | 可选 | 节点备注，默认 `Enzonic-Deploy` |
| `WS_PATH` | 可选 | WebSocket 路径，默认 `/`，一般不用改 |

不要设置名为 `HOST` 的变量，Enzonic 已用它表示监听地址。

## 获取节点链接

节点链接不是平台发的，是用 UUID + 域名拼出来的。三种获取方式：

### 1. 秘密路径页面（推荐）

设置好 `SUB_PATH` 后，浏览器打开：

```
https://<项目名>.enzonic.dev/<你的秘密路径>
```

页面会以卡片形式列出直连和优选 IP 的全部链接，支持深色模式，手机上也能看。
末尾多加一个 `/` 也能打开。页面上的按钮：

- **Copy all links**：一键复制全部链接，一行一条，可以直接粘贴导入客户端
- **Copy subscription URL**：复制订阅地址（当前页面地址加 `?format=sub`），
  填到 v2ray 等客户端的订阅分组里自动更新
- **Copy as plain text**：同样复制全部链接的纯文本
- 每张卡片上的 **Copy**：只复制这一条链接

复制成功后按钮会短暂变绿显示 Copied。

同一个地址加参数也可以换格式：

- `?format=sub`：给 v2ray 等客户端的订阅内容（base64）
- `?format=text`：纯文本，一行一条链接

秘密路径本身就相当于密码，知道它的人能拿到全部节点链接，不要分享、不要截图发出去，
也不要用 `test123`、`sub`、`admin` 这类能猜到的路径。

### 2. 自己拼

把 `<UUID>` 和 `<域名>` 换成你的，导入 v2ray / Shadowrocket / Clash 等客户端：

```
vless://<UUID>@<域名>:443?encryption=none&security=tls&sni=<域名>&type=ws&host=<域名>&path=%2F%3Fed%3D2048#Enzonic-Deploy
```

UUID 在 Deploy 控制台 Environment 里能看到，域名就是项目域名，丢了随时能重新拼。

### 3. 从客户端导出

已导入的节点在客户端里分享 / 导出二维码，也能再拿到链接。

## 优选 IP

域名本来就走 Enzonic 的 Cloudflare，所以可以套优选 IP：
只把链接里 `@` 后面的地址换成优选 IP，`sni` 和 `host` 保持你的域名不变，端口 443。
优选 IP 是否更快必须在自己的宽带上实测，隔一段时间会失效，需要重新测。

## 注意

- 免费版 server mode 闲置 15 分钟没请求会休眠，不是删除，配置都还在；
  下一个请求会把它叫醒，第一次连接慢几秒到十几秒，测速前先连一次热身。
  不要写脚本定时 ping 保活，绕休眠在免费服规则里是禁止的。
- 目前 Deploy 只跑在美国，欧洲和亚洲还没上线，从国内延迟较高，适合当备用节点，
  不要指望它打过近距离的自建节点。
- UDP 只转发 DNS（53 端口），其他 UDP 不通，这是这类免费平台的限制。
- 免费版每月 150 GB 流量，server mode 512 MB 内存。
- 个人自用，不要公开分享链接和秘密路径，不要做开放代理、不要卖节点，
  这也是 Enzonic 规则的要求。代理软件本身在它的规则里是明文允许的，
  不要把程序伪装成游戏插件之类的文件去躲扫描。
- 更新程序时，只替换仓库里的 `server.js` 并提交，Deploy 会自动重新部署；
  环境变量不用重新填。
- 改代码时同步更新这份 README，说明和代码一起提交，不要让文档落后于代码。
