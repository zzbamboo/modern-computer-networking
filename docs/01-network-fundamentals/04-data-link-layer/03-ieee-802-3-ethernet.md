---
description: IEEE 802.3 以太网使用 MAC 地址在本地网络中交付帧。帧中的长度/类型字段可以表示数据长度，也可以用 EtherType 标识后续协议或标签。接收端利用帧校验序列检测传输差错。
---

# IEEE 802.3 Ethernet：以太网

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
- **用 Length。** 采用 [IEEE 802.2 LLC](05-ieee-802-2-llc.md) 封装时，发送端在这里填写 LLC 首部和所承载数据的总字节数。接收端从 LLC 首部开始识别协议。若 LLC 携带 SNAP 扩展，SNAP 首部也计入长度。[IEEE 802.1 工作组的封装示例](https://www.ieee802.org/1/files/public/docs2013/bz-nfinn-LLC-tag-stacking-0813-v02.pdf#page=6)

**接收端按大端序读出这两个字节，再按数值判断其含义。**[IEEE 802.3 第 3.2.6 节](https://standards.ieee.org/ieee/802/10422/) · [IEEE EtherType 指南](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/ethertype.pdf)

| 字段值 | 解释 |
| --- | --- |
| `0`–`1500`（`0x0000`–`0x05dc`） | 按 Length 读取，表示 MAC 客户数据的字节数，填充另计。 |
| `1501`–`1535`（`0x05dd`–`0x05ff`） | 两种解释之间的未定义区间。 |
| `1536`–`65535`（`0x0600`–`0xffff`） | 按 Type 读取，字段值是 EtherType。 |

例如，承载同一份 100 字节的 IPv4 数据报时，Ethernet II 帧在偏移 `12` 处写入 `08 00`，IPv4 首部从偏移 `14` 开始。采用 [LLC/SNAP 封装](05-ieee-802-2-llc.md#ieee-802-3-与-llc-snap)时，偏移 `12` 处写入长度 `00 6c`（108 字节），IPv4 首部从偏移 `22` 开始。

### Ethernet II 的 EtherType 速查表

下表按 Type 值从小到大排列。例如，抓包时看到 Type 字段的两个字节是 `86 dd`，就查 `0x86dd`（IPv6）。若这里读到的是长度，且后面跟着 LLC 首部，可查 [LLC/SNAP 协议速查表](05-ieee-802-2-llc.md#llc-snap-协议速查表)。[IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml) · [IEEE 802.3 控制帧示例](https://www.ieee802.org/1/files/public/docs2005/aj-martin-use-cases-0905.pdf#page=34) · [RFC 5332 第 4 节](https://www.rfc-editor.org/rfc/rfc5332.html#section-4)

| Type 值 | 协议或标签 | 含义与用途 |
| --- | --- | --- |
| `0x0800` | [IPv4](../05-network-layer/03-ipv4.md) | 承载 IPv4 数据报。 |
| `0x0806` | [ARP](06-arp.md) | 根据 IPv4 地址查询 MAC 地址，请求和应答都用此值。 |
| `0x8035` | [RARP](https://www.rfc-editor.org/rfc/rfc903.html) | 早期主机根据自身的 MAC 地址查询 IPv4 地址。 |
| `0x8100` | [802.1Q C-Tag](09-ieee-802-1q-vlan.md) | 客户 VLAN 标签，常见于单标签帧和 QinQ 内层。 |
| `0x86dd` | [IPv6](../05-network-layer/04-ipv6.md) | 承载 IPv6 数据报，包括[邻居发现](../05-network-layer/06-ndp.md)报文。 |
| `0x8808` | MAC Control | 操作码为 `0x0001` 时表示 PAUSE 流控帧。 |
| `0x8809` | Slow Protocols | 子类型为 `0x01` 时表示链路聚合控制协议（[LACP](11-ieee-802-1ax-lacp.md)）。 |
| `0x8847` | [MPLS](../05-network-layer/24-mpls.md) | 用于单播帧，以及栈顶标签由下游分配的组播帧。 |
| `0x8848` | MPLS（上游分配） | 仅用于栈顶标签由上游分配的组播以太网帧。 |
| `0x8863` | [PPPoE 发现](08-pppoe.md) | 发现接入集中器、建立或终止会话。 |
| `0x8864` | [PPPoE 会话](08-pppoe.md) | PPPoE 首部之后是 PPP 协议号和数据。 |
| `0x888e` | [802.1X EAPOL](13-ieee-802-1x.md) | 在局域网内传送端口接入认证等控制报文。 |
| `0x88a8` | [802.1Q S-Tag](09-ieee-802-1q-vlan.md#qinq-与运营商桥接) | 服务 VLAN 标签，常见于 QinQ 外层。 |
| `0x88cc` | [LLDP](12-ieee-802-1ab-lldp.md) | 向直连邻居通告设备和端口信息。 |
| `0x88e5` | [MACsec](14-ieee-802-1ae-macsec.md) | 标识受完整性保护、可选加密的以太网帧。 |
| `0x88f7` | PTP（IEEE 1588） | 直接在以太网上传送精确时间同步报文。 |
| `0x8902` | [以太网 CFM](https://www.rfc-editor.org/rfc/rfc7455.html) | 检查以太网连通性并定位故障。 |
| `0x8915` | [RoCE v1](https://docs.nvidia.com/doca/sdk/rdma-over-converged-ethernet.pdf#page=4) | 在以太网上承载远程直接内存访问（RDMA）报文。 |

**EtherType 只标识紧随其后的内容。** 例如，以太网直接承载 IPv4 时，无论里面是 TCP 还是 UDP，Type 都是 `0x0800`。接收端再读 IPv4 首部的 `Protocol` 字段，`6` 表示 TCP，`17` 表示 UDP。[IANA 协议号表](https://www.iana.org/assignments/protocol-numbers/protocol-numbers.xhtml)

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

主机 A、主机 B 和路由器 R 接在同一个以太网上，A 的默认网关是 R。三个接口的地址如下。

| 接口 | IPv4 地址 | MAC 地址 |
| --- | --- | --- |
| 主机 A | `192.0.2.10/24` | `02:00:00:00:00:0a` |
| 主机 B | `192.0.2.20/24` | `02:00:00:00:00:0b` |
| 路由器 R 的局域网接口 | `192.0.2.1/24` | `02:00:00:00:00:01` |

A 先查路由，再通过邻居缓存或 [ARP](06-arp.md#请求与应答) 找到下一跳的 MAC。下面是 A 分别发往 B 和远端主机的两个无标签以太网帧的前 14 个字节。最左列列出帧内的目的 IP，便于对照。

```text
IPv4 destination    Dst MAC            Src MAC            Type
192.0.2.20          02 00 00 00 00 0b  02 00 00 00 00 0a  08 00
198.51.100.20       02 00 00 00 00 01  02 00 00 00 00 0a  08 00
```

两帧的源 MAC 和 EtherType 相同。第一帧的目的 MAC 是 B 的地址。第二帧经 R 转发，目的 MAC 是 R 的地址，帧内的目的 IP 仍为 `198.51.100.20`。沿途的[二层交换机](02-layer-2-switching.md)根据目的 MAC 选择出站端口，R 取出数据报后再查路由。[RFC 1812 第 5.2 节](https://www.rfc-editor.org/rfc/rfc1812.html#section-5.2) · [IPv6 邻居发现](../05-network-layer/06-ndp.md)

## 共享介质与全双工链路

集线器连接的半双工以太网使用 [CSMA/CD](01-data-link-layer-fundamentals.md#csma-cd) 处理碰撞。现代交换式以太网通常在交换机端口和对端之间使用点到点全双工链路，两端可同时收发，无需运行 CSMA/CD。各端口独立收发，但多个入站端口同时向一个繁忙端口转发时，仍可能发生排队和丢帧。[IEEE 802.3](https://standards.ieee.org/ieee/802/10422/) · [以太网 PHY 的收发过程](../03-physical-layer.md#一条以太网链路如何建立)
