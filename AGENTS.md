# 项目约定

- 使用简体中文。仅在明确要求时补写章节正文或扩展目录。
- 章节顺序以 `SUMMARY.md` 为准。每级从 `01` 编号，调整章节时同步更新目录。
- 本书**通常采用 OSI 七层模型的层次编号，同时使用 TCP/IP 协议体系讨论实际通信**。层名使用中英文标注，例如 L1 物理层（Physical Layer）和 L2 数据链路层（Data Link Layer）。
- 内核源码分析以 Linux 6.1.194 为准，核对文件路径、函数名和调用关系。
- 实验写清环境、步骤、验证方法和清理命令，区分预期结果与实测结果。
- 沿用 VitePress 默认主题。文档检查脚本使用 Python 3。
- 修改后运行 `pnpm check` 和 `pnpm docs:build`。
- 最后的页面展示检查由开发者来做。
- 该项目的阅读者默认有计算机、计算机网络基础。
- docs/01-network-fundamentals/ 下的04～07这种协议的不要引用`hell`示例。先讲协议格式和内容，协议字段都要全描述清楚。并在讲协议时优先使用ASCII 协议报文格式图，并给出RFC网页地址。
- docs/ 01-network-fundamentals 02-linux-networking 03-advanced-networking 的内容中都不需要写linux实验，实验最后统一放在04-network-labs中。
- 文件名称修改最好用`git mv`命令,尽最大努力保持git记录完整，不要动不动就直接用系统mv命令，这样会导致git要重新追踪。 
