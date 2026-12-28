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

帧头占 14 字节，FCS 占 4 字节，因此无标签基本帧的长度是 64–1518 字节。常见以太网接口的 IP MTU 为 1500 字节，对应最大 IP 数据报长度，计入 IP 首部。如果 IPv4 数据报只有 33 字节，以太网会填充 13 字节，使数据和填充达到 46 字节。最终 MAC 帧长为 `14 + 33 + 13 + 4 = 64` 字节，IPv4 总长度仍是 33 字节。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html)

### Length/Type 与 Ethernet II

Length 和 Type 共用帧首偏移 `12` 处的两个字节。**发送端按所用的封装格式填写这个字段。**

- **用 Type。** 采用 Ethernet II 封装时，发送端在这里填写 EtherType，接收端据此识别后续协议。以太网上的 IPv4、ARP 和 IPv6 通常采用这种封装，对应的 EtherType 分别是 `0x0800`、`0x0806` 和 `0x86dd`。[RFC 1122 第 2.3.3 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-2.3.3) · [IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml)
- **用 Length。** 按 IEEE 802.2 LLC 封装发送时，例如标准 STP 的 BPDU，发送端在这里填写 LLC 首部和其承载数据的总字节数，填充另计。接收端根据 LLC 首部识别上层协议。使用 SNAP 扩展时，SNAP 首部也计入长度，协议标识由 SNAP 携带。[IEEE 802.1 工作组的封装示例](https://www.ieee802.org/1/files/public/docs2013/bz-nfinn-LLC-tag-stacking-0813-v02.pdf#page=6) · [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

同一个 100 字节的 IPv4 数据报可以用两种格式封装。Ethernet II 在偏移 `12` 处放 `08 00`。RFC 1042 的 LLC/SNAP 封装在同一位置放 `00 6c`，即 8 字节首部加 100 字节 IPv4 数据报，IPv4 的 `08 00` 放在 SNAP 首部末尾。下图省略 FCS。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html) · [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

```
Ethernet II  [Dst MAC][Src MAC][08 00][IPv4 datagram (100 B)]
LLC/SNAP     [Dst MAC][Src MAC][00 6c][aa aa 03 00 00 00 08 00][IPv4 datagram (100 B)]
```

**接收端按大端序读出这两个字节，再按数值判断其含义。**[IEEE 802.3 第 3.2.6 节](https://standards.ieee.org/ieee/802/10422/) · [IEEE EtherType 指南](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/ethertype.pdf)

| 字段值 | 解释 |
| --- | --- |
| `0`–`1500`（`0x0000`–`0x05dc`） | 按 Length 读取，表示 MAC 客户数据的字节数，填充另计。 |
| `1501`–`1535`（`0x05dd`–`0x05ff`） | 两种解释之间的未定义区间。 |
| `1536`–`65535`（`0x0600`–`0xffff`） | 按 Type 读取，字段值是 EtherType。 |

如果在偏移 `12` 处读到 `0x8100`，它标识一个 IEEE 802.1Q 客户 VLAN 标签，需要越过 4 字节标签再读后面的 Length/Type。带一个标签、仍承载 1500 字节 IP 数据报的帧长为 1522 字节（含 FCS）。[IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml) · [VLAN](06-vlan.md)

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
