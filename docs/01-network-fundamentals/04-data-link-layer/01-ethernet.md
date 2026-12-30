# Ethernet：以太网协议

以太网用 MAC 地址在同一个二层网络内交付帧。IEEE 802.3 规定了以太网的帧格式、介质访问方式和多种物理层规范。[IEEE 802.3](https://standards.ieee.org/ieee/802/10422/)

## 以太网帧的格式

下图按发送顺序展示无 VLAN 标签的基本以太网帧。图上方标出各字段从帧首开始的字节偏移，`N` 为数据与填充的总长度，`B` 表示字节。[IEEE 802.3 第 3 条](https://standards.ieee.org/ieee/802/10422/)

```
0          6          12            14               14+N
+----------+----------+-------------+----------------+-------+
| Dst MAC  | Src MAC  | Length/Type | Data + Padding |  FCS  |
|   6 B    |   6 B    |     2 B     |   46-1500 B    |  4 B  |
+----------+----------+-------------+----------------+-------+
```

前导码（7 字节）和帧起始定界符 SFD（1 字节）先于目的 MAC 发送，分别用于同步和标记帧的开始。MAC 帧长度从目的 MAC 算到 FCS，前导码、SFD 和帧间间隔都在此范围之外。[Wireshark 的以太网帧说明](https://wiki.wireshark.org/ethernet)

- **目的 MAC（`Dst MAC`）** 指定帧的接收方，可以是单播、组播或广播地址。
- **源 MAC（`Src MAC`）** 标识发送帧的接口，使用单播地址。
- **长度/类型（`Length/Type`）** 根据字段值表示 MAC 客户数据的字节数，或者用 EtherType 标识后续的协议或标签。
- **数据与填充（`Data + Padding`）** 携带 MAC 客户数据，例如 IP 数据报。无标签基本帧的数据不足 46 字节时，发送端添加填充，补足到 46 字节。
- **帧校验序列（`FCS`）** 保存从目的 MAC 到数据与填充末尾计算出的 CRC-32 校验值。接收端用它检测传输差错，通常会丢弃校验失败的帧。[IEEE 802.3 第 3 条](https://standards.ieee.org/ieee/802/10422/)

帧头占 14 字节，FCS 占 4 字节，因此无标签基本帧的长度是 64–1518 字节。采用 Ethernet II 封装时，常见的 IP MTU 为 1500 字节，对应最大 IP 数据报长度，计入 IP 首部。如果 IPv4 数据报只有 33 字节，以太网会填充 13 字节，使数据和填充达到 46 字节。最终 MAC 帧长为 `14 + 33 + 13 + 4 = 64` 字节，IPv4 总长度仍是 33 字节。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html)

### Length/Type 与 Ethernet II

Length 和 Type 共用帧首偏移 `12` 处的两个字节。**发送端按所用的封装格式填写这个字段。**

- **用 Type。** 采用 Ethernet II 封装时，发送端在这里填写 EtherType，接收端据此识别紧随其后的协议或标签。例如，`0x0800` 表示接下来是 IPv4 首部。[RFC 1122 第 2.3.3 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-2.3.3) · [RFC 9542](https://www.rfc-editor.org/rfc/rfc9542.html)
- **用 Length。** 采用 IEEE 802.2 LLC 封装时，发送端在这里填写 LLC 首部和所承载数据的总字节数。接收端从 LLC 首部开始识别协议。若 LLC 携带 SNAP 扩展，SNAP 首部也计入长度。[IEEE 802.1 工作组的封装示例](https://www.ieee802.org/1/files/public/docs2013/bz-nfinn-LLC-tag-stacking-0813-v02.pdf#page=6)

**接收端按大端序读出这两个字节，再按数值判断其含义。**[IEEE 802.3 第 3.2.6 节](https://standards.ieee.org/ieee/802/10422/) · [IEEE EtherType 指南](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/ethertype.pdf)

| 字段值 | 解释 |
| --- | --- |
| `0`–`1500`（`0x0000`–`0x05dc`） | 按 Length 读取，表示 MAC 客户数据的字节数，填充另计。 |
| `1501`–`1535`（`0x05dd`–`0x05ff`） | 两种解释之间的未定义区间。 |
| `1536`–`65535`（`0x0600`–`0xffff`） | 按 Type 读取，字段值是 EtherType。 |

### Ethernet II 的 EtherType 速查表

下表按 Type 值从小到大排列。例如，抓包时看到 Type 字段的两个字节是 `86 dd`，就查 `0x86dd`（IPv6）。[IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml) · [IEEE 802.3 控制帧示例](https://www.ieee802.org/1/files/public/docs2005/aj-martin-use-cases-0905.pdf#page=34) · [RFC 5332 第 4 节](https://www.rfc-editor.org/rfc/rfc5332.html#section-4)

| Type 值 | 协议或标签 | 含义与用途 |
| --- | --- | --- |
| `0x0800` | [IPv4](../05-network-layer/01-ipv4.md) | 承载 IPv4 数据报。 |
| `0x0806` | [ARP](03-arp.md) | 根据 IPv4 地址查询 MAC 地址，请求和应答都用此值。 |
| `0x8035` | [RARP](https://www.rfc-editor.org/rfc/rfc903.html) | 早期主机根据自身的 MAC 地址查询 IPv4 地址。 |
| `0x8100` | [802.1Q C-Tag](06-vlan.md) | 客户 VLAN 标签，常见于单标签帧和 QinQ 内层。 |
| `0x86dd` | [IPv6](../05-network-layer/02-ipv6.md) | 承载 IPv6 数据报，包括[邻居发现](../05-network-layer/04-ndp.md)报文。 |
| `0x8808` | MAC Control | 操作码为 `0x0001` 时表示 PAUSE 流控帧。 |
| `0x8809` | Slow Protocols | 子类型为 `0x01` 时表示链路聚合控制协议（[LACP](09-lacp.md)）。 |
| `0x8847` | [MPLS](../05-network-layer/17-mpls.md) | 用于单播帧，以及栈顶标签由下游分配的组播帧。 |
| `0x8848` | MPLS（上游分配） | 仅用于栈顶标签由上游分配的组播以太网帧。 |
| `0x8863` | [PPPoE 发现](05-pppoe.md) | 发现接入集中器、建立或终止会话。 |
| `0x8864` | [PPPoE 会话](05-pppoe.md) | PPPoE 首部之后是 PPP 协议号和数据。 |
| `0x888e` | [802.1X EAPOL](11-ieee-802-1x.md) | 在局域网内传送端口接入认证等控制报文。 |
| `0x88a8` | [802.1Q S-Tag](07-qinq.md) | 服务 VLAN 标签，常见于 QinQ 外层。 |
| `0x88cc` | [LLDP](10-lldp.md) | 向直连邻居通告设备和端口信息。 |
| `0x88e5` | [MACsec](12-macsec.md) | 标识受完整性保护、可选加密的以太网帧。 |
| `0x88f7` | PTP（IEEE 1588） | 直接在以太网上传送精确时间同步报文。 |
| `0x8902` | [以太网 CFM](https://www.rfc-editor.org/rfc/rfc7455.html) | 检查以太网连通性并定位故障。 |
| `0x8915` | [RoCE v1](https://docs.nvidia.com/doca/sdk/rdma-over-converged-ethernet.pdf#page=4) | 在以太网上承载远程直接内存访问（RDMA）报文。 |

**EtherType 只标识紧随其后的内容。** 例如，以太网直接承载 IPv4 时，无论里面是 TCP 还是 UDP，Type 都是 `0x0800`。接收端再读 IPv4 首部的 `Protocol` 字段，`6` 表示 TCP，`17` 表示 UDP。[IANA 协议号表](https://www.iana.org/assignments/protocol-numbers/protocol-numbers.xhtml)

### IEEE 802.2 LLC 与 SNAP

逻辑链路控制（Logical Link Control，LLC）通过服务访问点（SAP）区分上层协议。子网访问协议（Subnetwork Access Protocol，SNAP）是 LLC 的可选扩展。下图从无标签帧的 `Length` 字段开始，展示一个 100 字节的 IPv4 数据报如何封装。[RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html) · [RFC 9542 第 3 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-3)

```text
         |<----- LLC (3 B) ----->|<--- SNAP (5 B) -->|
12       14     15     16        17         20       22
+--------+------+------+---------+----------+--------+---------------+
| Length | DSAP | SSAP | Control |   OUI    |  PID   | IPv4 datagram |
| 00 6c  |  aa  |  aa  |   03    | 00 00 00 | 08 00  |     100 B     |
+--------+------+------+---------+----------+--------+---------------+
```

- **DSAP 和 SSAP** 各占 1 字节，分别标识目的和源服务访问点。
- **Control** 占 1 或 2 字节，指明 LLC 帧的种类。图中的 `0x03` 占 1 字节，表示无编号信息帧（UI）。[LLC 帧格式](https://www.cisco.com/c/en/us/support/docs/ibm-technologies/logical-link-control-llc/12247-45.html)
- **OUI 和 PID** 分别是 3 字节的组织唯一标识符和 2 字节的协议标识符。两者共同标识所承载的协议。OUI 为 `00 00 00` 时，PID 就是 [EtherType](#ethernet-ii-的-ethertype-速查表)。

同一份 IPv4 数据报用 Ethernet II 封装时，偏移 `12` 处直接写入 `08 00`。图中该位置的 `00 6c` 表示长度 `3 + 5 + 100 = 108` 字节，标识 IPv4 的 `08 00` 位于 SNAP 首部末尾。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html) · [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

### LLC/SNAP 协议速查表

先看 `Length` 后的 3 个字节。**若为 `aa aa 03`，再读 5 字节的 SNAP 首部。** 表中各值均为十六进制，“—”表示没有该字段。[IEEE 802.1 工作组的 LLC 地址说明](https://www.ieee802.org/1/files/public/docs2020/maint-seaman-protocol-ids-in-std-802-0520-v01.pdf#page=7) · [Cisco 控制协议编号表](https://www.cisco.com/c/en/us/support/docs/switches/catalyst-6500-series-switches/24330-185.html)

| LLC 首部 | SNAP OUI | SNAP PID | 后续内容 |
| --- | --- | --- | --- |
| `42 42 03` | — | — | [STP、RSTP 或 MSTP 的 BPDU](08-stp.md#bpdu-的以太网封装)。 |
| `fe fe 03` | — | — | ISO 网络层协议，下一字节为 [`0x83`](https://www.rfc-editor.org/rfc/rfc7356.html#section-3.1) 时为 [IS-IS](../05-network-layer/08-is-is.md)。 |
| `aa aa 03` | `00 00 00` | `08 00` | [IPv4](../05-network-layer/01-ipv4.md) 数据报。 |
| `aa aa 03` | `00 00 00` | `08 06` | [ARP](03-arp.md) 请求或应答。 |
| `aa aa 03` | `00 00 00` | `86 dd` | [IPv6](../05-network-layer/02-ipv6.md) 数据报。 |
| `aa aa 03` | `00 00 0c` | `01 0b` | Cisco PVST+ 或 Rapid PVST+ 按 VLAN 发送的 BPDU。 |
| `aa aa 03` | `00 00 0c` | `20 00` | Cisco CDP 邻居发现报文。 |
| `aa aa 03` | `00 00 0c` | `20 03` | Cisco VTP 报文，用于分发 VLAN 配置信息。 |
| `aa aa 03` | `00 00 0c` | `20 04` | Cisco DTP 报文，用于协商中继链路（Trunk）。 |

### 带 VLAN 标签时如何找到内层协议

遇到 `0x8100` 或 `0x88a8` 时，这两个字节就是标签协议标识符（TPID），紧随其后的是 2 字节标签控制信息（TCI）。**每读完一个 4 字节的 VLAN 标签，就再读一次 Length/Type。** [RFC 9542](https://www.rfc-editor.org/rfc/rfc9542.html) · [IEEE 802.1Q 标签格式](https://www.ieee802.org/1/files/public/docs2020/dk-fedyk-dot1aedk-vlan-discussion-0320-v01.pdf#page=6)

下面三帧承载同一个 IPv4 数据报，从偏移 `12` 开始列出字节。每对方括号表示一个 VLAN 标签。

```
Untagged  08 00  IPv4 ...
802.1Q    [81 00 00 64] 08 00  IPv4 ...
QinQ      [88 a8 00 c8] [81 00 00 64] 08 00  IPv4 ...
```

三帧中标识 IPv4 的 `08 00` 分别位于偏移 `12`、`16` 和 `20`。TCI 的低 12 位是 VLAN ID，因此 QinQ 帧的外层 `00 c8` 对应服务 VLAN 200，内层 `00 64` 对应客户 VLAN 100。

承载 1500 字节 IP 数据报时，单标签帧长为 `14 + 4 + 1500 + 4 = 1522` 字节（含 FCS），双标签帧再多 4 字节，长 1526 字节。

## 目的 MAC 地址如何确定

以太网 MAC 地址通常写成六组十六进制数，例如 A 的 `02:00:00:00:00:0a` 和 B 的 `02:00:00:00:00:0b`。首字节的最低位是 I/G 位，`0` 表示单个地址，`1` 表示组地址。组地址包括用于一组接收者的组播地址（例如 IPv6 组播使用的 `33:33` 前缀）和二层广播地址 `ff:ff:ff:ff:ff:ff`。首字节的次低位是 U/L 位，这两个示例地址的该位为 `1`，由本地管理。[RFC 9542 第 2.1 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-2.1) · [RFC 2464 第 7 节](https://www.rfc-editor.org/rfc/rfc2464.html#section-7)

发送 IPv4 单播时，主机先根据路由确定出站接口和下一跳 IP，再用邻居缓存或 ARP 获得下一跳的 MAC 地址。设 A 和 B 位于同一个以太网和 IPv4 子网，B 的 IP 为 `192.0.2.20/24`。A 发给 B 时，下一跳是 `192.0.2.20`，以太网目的 MAC 就是 B 的地址。如果 A 要发往另一个网段，例如 `198.51.100.20`，并且路由指定网关 `192.0.2.1`，A 发出的帧以网关的 MAC 为目的地址，帧内的目的 IP 仍为 `198.51.100.20`。网关取出 IP 数据报并再次查路由。如果出站链路也是以太网，网关用出站接口的 MAC 和新下一跳的 MAC 重新封装。[RFC 1812 第 5.2 节](https://www.rfc-editor.org/rfc/rfc1812.html#section-5.2) · [ARP](03-arp.md) · [IPv6 邻居发现](../05-network-layer/04-ndp.md)

## 交换机如何转发帧

设 A、B 和主机 C 分别接在同一台交换机的端口 1、2、3，三个端口处于同一个 VLAN。交换机收到普通数据帧时，从**源 MAC** 学习帧从哪个端口进来，并写入转发表（FDB，Forwarding Database）。随后，它根据**目的 MAC** 决定出站端口。[IEEE 802.1 桥接教程](https://www.ieee802.org/802_tutorials/2013-03/8021-IETF-tutorial-final.pdf#page=12)

| 目的 MAC | 转发行为 |
| --- | --- |
| 已知单播 | 发往 FDB 指定的端口。若查到入站端口，普通桥接不会把帧发回该端口。 |
| 未知单播 | 在同一 VLAN 内向其他允许转发的端口泛洪，帧仍携带原来的单播目的地址。 |
| 广播 | 在同一 VLAN 内向其他允许转发的端口泛洪。 |
| 普通组播 | 可以在同一 VLAN 内泛洪，也可以根据组播转发表选择出站端口。IGMP/MLD 侦听可以根据接收者的订阅缩小转发范围。 |

A 第一次向 B 发送 IPv4 数据报时，若 A 的邻居缓存里还没有 B 的 MAC，A 会广播 ARP 请求。交换机先从请求的源 MAC 学到 A 在端口 1，再把请求发到端口 2 和 3。B 的单播 ARP 应答让交换机学到 B 在端口 2。交换机查到 A 已经在 FDB 里，于是把应答发往端口 1。随后，交换机按 FDB 把承载 IPv4 数据报的帧从端口 2 发往 B。[RFC 826](https://www.rfc-editor.org/rfc/rfc826.html)

主机的邻居表把下一跳 IP 映射到 MAC，交换机的 FDB 把 MAC 映射到端口。两张表独立维护。即使 A 的邻居表里还有 B 的 MAC，交换机也可能因为 B 的动态 FDB 条目老化而泛洪下一帧单播。若交换网络有环路，广播和未知单播的副本可能反复经过同一条链路。STP 为二层转发选择无环拓扑。[Linux 网桥文档](https://www.kernel.org/doc/html/latest/networking/bridge.html) · [STP](08-stp.md)

## 共享介质与全双工链路

早期的同轴以太网和连接集线器的半双工以太网共享传输介质。站点先侦听介质是否空闲。若两个站点几乎同时起发而发生碰撞，发送端检测碰撞后停止本次发送，随机退避再尝试。这是载波侦听多路访问与碰撞检测（CSMA/CD）。现代交换式以太网通常在交换机端口和对端之间使用点到点全双工链路，两端可同时收发，无需运行 CSMA/CD。各端口独立收发，但多个入站端口同时向一个繁忙端口转发时，仍可能发生排队和丢帧。[IEEE 802.3](https://standards.ieee.org/ieee/802/10422/) · [以太网 PHY 的收发过程](../03-physical-layer.md#一条以太网链路如何建立)
