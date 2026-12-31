# 现代计算机网络

**协议原理、Linux 内核与工程实践**

*Modern Computer Networking — Protocols, the Linux Kernel, and Network Engineering*

[在线阅读](https://net.zhumouren.cn/) · [全书目录](SUMMARY.md)

《现代计算机网络》面向已有计算机网络基础的读者，以 Linux 为主要实现平台。全书从网络协议的设计与报文交互讲起，结合 **Linux 6.1.194** 内核源码分析数据包的处理过程，探讨复杂网络的设计与实现，并通过可复现的实验验证协议行为和系统配置。

## 全书结构

| 篇目 | 内容 |
| --- | --- |
| [第一篇 计算机网络基础](docs/01-network-fundamentals/README.md) | 网络分层与封装、TCP/IP 协议族、各层协议的报文格式与交互过程 |
| [第二篇 Linux 网络与内核网络子系统](docs/02-linux-networking/README.md) | 网络设备、收发包路径、协议栈、路由、Netfilter 和流量控制 |
| [第三篇 Linux 高级网络](docs/03-advanced-networking/README.md) | 高级路由、代理与隧道、容器网络、负载均衡和可编程网络 |
| [第四篇 Linux 网络实验](docs/04-network-labs/README.md) | 网络拓扑搭建、报文捕获、系统观测与实验结果分析 |

## 网站预览与发布

网站使用 VitePress。建议与 GitHub Actions 保持一致，使用 Node.js 24、pnpm 12.29.0 和 Python 3。在仓库根目录安装依赖并启动开发服务器。

```sh
pnpm install --frozen-lockfile
pnpm docs:dev
```

打开终端显示的本地地址即可预览。修改 Markdown 文件并保存后，页面会自动更新。

发布前可依次检查目录、构建静态网站并预览构建结果。

```sh
pnpm check
pnpm docs:build
pnpm docs:preview
```

推送到 `main` 分支后，[GitHub Actions](.github/workflows/deploy-pages.yml) 会自动检查并构建网站。全部通过后，将 `.vitepress/dist/` 发布到 GitHub Pages。
