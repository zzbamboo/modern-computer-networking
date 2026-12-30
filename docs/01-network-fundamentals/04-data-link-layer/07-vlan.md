# VLAN：虚拟局域网标记标准

VLAN（Virtual Local Area Network，虚拟局域网）把一个交换网络划分成多个独立的广播域。同一 VLAN 的主机可以接在不同的交换机上。多个 VLAN 共用一条以太网链路时，接收端可以通过 IEEE 802.1Q 标签区分这些 VLAN 的帧。[IEEE 802.1Q-2022](https://1.ieee802.org/maintenance/p802-1q-rev/)

## 802.1Q 帧格式

下图展示带一个客户 VLAN 标签（Customer VLAN Tag，C-Tag）的以太网帧。标签占 4 字节，插在源 MAC 和原来的 [Length/Type](01-ieee-802-3-ethernet.md#length-type-与-ethernet-ii) 之间。图上方是从目的 MAC 开始计算的字节偏移，`N` 是数据与填充的总字节数。[RFC 9542 第 3 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-3) · [IEEE 802.1Q 标签格式](https://www.ieee802.org/1/files/public/docs2020/dk-fedyk-dot1aedk-vlan-discussion-0320-v01.pdf#page=6)

```text
0         6         12     14     16            18               18+N
+---------+---------+------+------+-------------+----------------+-----+
| Dst MAC | Src MAC | TPID | TCI  | Length/Type | Data + Padding | FCS |
| 6 B     | 6 B     | 2 B  | 2 B  | 2 B         | N B            | 4 B |
+---------+---------+------+------+-------------+----------------+-----+
                    |<-- C-Tag -->|
```

目的 MAC 和源 MAC 仍分别标识帧的接收方和发送方。接收端在偏移 `12` 处读到 `81 00`，就按 C-Tag 解析接下来的两个字节，再从偏移 `16` 处读取原来的长度或类型。例如，该处的 `08 06` 表示从偏移 `18` 开始的是 [ARP](04-arp.md) 报文，`08 00` 则表示 IPv4 数据报。[IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml)

### 标签的字段

标签由标签协议标识符（Tag Protocol Identifier，TPID）和标签控制信息（Tag Control Information，TCI）组成。两者都按网络字节序存放。下图每行 16 位，左侧为字节偏移，上方为每个 16 位整数的位号，最低位是第 0 位。

```text
       15  14  13  12  11  10   9   8   7   6   5   4   3   2   1   0
      +---------------------------------------------------------------+
12    |                         TPID (0x8100)                         |
      +-----------+---+-----------------------------------------------+
14    |    PCP    |DEI|                      VID                      |
      +-----------+---+-----------------------------------------------+
```

| 字段 | 长度 | 含义与取值 |
| --- | --- | --- |
| `TPID` | 16 位 | 用 EtherType 标识标签类型。客户标签（C-Tag）取 `0x8100`，服务标签（S-Tag）取 `0x88a8`。在标准 QinQ 封装中，S-Tag 位于外层，C-Tag 位于内层。 |
| `PCP` | 3 位 | 优先级码点（Priority Code Point），取值为 `0`–`7`。交换机可将它映射到不同的流量类别，再按出站端口的调度策略发送。 |
| `DEI` | 1 位 | 丢弃资格指示位（Drop Eligible Indicator）。启用 DEI 的交换机在拥塞时可优先丢弃标为 `1` 的帧。标为 `0` 的帧仍可能因队列已满而被丢弃。 |
| `VID` | 12 位 | VLAN 标识符（VLAN Identifier），占 TCI 的低 12 位。`1`–`4094` 可用来标识 VLAN，`0` 表示标签未指定 VLAN，`4095`（`0xfff`）保留。 |

早期的 C-Tag 格式图把第 12 位标为 CFI（Canonical Format Indicator，规范格式指示位）。从 IEEE 802.1Q-2011 起，这一位改作 DEI。两种格式中 VID 的位置相同。[RFC 6325 第 4.1.1 节](https://www.rfc-editor.org/rfc/rfc6325.html#section-4.1.1) · [RFC 7780 第 7 节](https://www.rfc-editor.org/rfc/rfc7780.html#section-7) · [PCP 与 DEI 的含义](https://www.juniper.net/documentation/en_US/day-one-books/HDN.pdf#page=63)

### 从报文字节读出 VLAN ID

假设从帧首偏移 `12` 开始的 6 个字节是 `81 00 b1 2c 08 00`。取出中间的 `b1 2c`，按高字节在前读成 `0xb12c`，再按位拆开。

```text
TPID  |            TCI             | EtherType   # 字段名
81 00 |           b1 2c            | 08 00       # 报文字节（十六进制）
      | 101 |  1  | 0001 0010 1100 |             # TCI 的 16 位（二进制）
      | PCP | DEI |      VID       |             # TCI 子字段名
      |  5  |  1  |      300       |             # 子字段值（十进制）
```

这里 `PCP = 5`，`DEI = 1`，`VID = 0xb12c & 0x0fff = 0x12c = 300`。若把同一帧的 PCP 和 DEI 都置零，TCI 变为 `01 2c`，帧仍属于 VLAN 300。

### 帧长与 IP MTU

帧校验序列（FCS）覆盖从目的 MAC 到数据与填充末尾的所有字节，包括标签。交换机插入、移除或改写标签后，要根据出站帧的内容重新计算 FCS。[802.1Q 封装与 FCS](https://www.cisco.com/c/en/us/support/docs/lan-switching/8021q/17056-741-4.html)

以 Ethernet II 直接承载一个 1500 字节的 IP 数据报为例。帧长从目的 MAC 算到 FCS，无标签时为 `14 + 1500 + 4 = 1518` 字节，带一个 C-Tag 时为 `18 + 1500 + 4 = 1522` 字节。VLAN 标签位于原来的 Length/Type 之前，不占用这 1500 字节的以太网载荷。只要沿途带标签的链路都支持 1522 字节的帧，IP MTU 就可以保持 1500 字节。[IEEE 802.3 帧长说明](https://www.ieee802.org/3/as/public/0607/802.3as_overview.pdf#page=15)

短帧还要考虑填充。无标签帧和单个 C-Tag 帧的最小帧长都是 64 字节，后者的数据与填充合计至少占 `64 - 18 - 4 = 42` 字节。以 28 字节的 ARP 报文为例，直接构造单标签帧时填充 14 字节就够了。如果交换机给一个已经填充到 64 字节的无标签帧插入标签，保留原来的 18 字节填充，发出的帧就有 68 字节。

## 交换机如何按 VLAN 转发帧

两台只收发无标签帧的主机也能通过带标签的链路通信。交换机在**入站时确定帧所属的 VLAN**，在**出站时决定是否携带标签**。

### 入站分类与 PVID

在按端口划分 VLAN 的网络中，端口 VLAN 标识符（Port VLAN Identifier，PVID）为没有指定 VLAN 的入站帧提供默认 VID。[IEEE 802.1Q 端口参数](https://www.ieee802.org/1/files/public/docs2020/dk-fedyk-dot1aedk-vlan-discussion-0320-v01.pdf#page=8) · [RFC 4363 第 5 节](https://www.rfc-editor.org/rfc/rfc4363.html#section-5)

假设端口的 PVID 为 100，允许接收下表中的三种帧，且端口同时属于 VLAN 100 和 200。示例字节都从源 MAC 之后开始。

| 入站帧 | 示例字节 | 如何确定 VLAN |
| --- | --- | --- |
| 无标签帧（Untagged） | `08 00 ...` | 直接读到 IPv4 的 EtherType，按 PVID 归入 VLAN 100。 |
| 优先级标签帧（Priority-tagged） | `81 00 a0 00 08 00 ...` | PCP 为 5，VID 为 0。标签携带优先级，仍按 PVID 归入 VLAN 100。 |
| VLAN 标签帧（VLAN-tagged） | `81 00 00 c8 08 00 ...` | VID 为 200，按标签归入 VLAN 200。 |

端口可以限制接收的帧类型。如果配置为只接收带有效 VLAN ID 的数据帧，表中前两种帧都会被丢弃。确定 VID 后，若启用了入站过滤（Ingress Filtering），交换机还要检查入站端口是否属于该 VLAN。例如，上述端口只属于 VLAN 100 和 200，收到 VID 为 300 的帧时会丢弃它，不会改用 PVID 100 转发。

### MAC 地址学习与出站标记

以独立 VLAN 学习（Independent VLAN Learning，IVL）为例，交换机按 VLAN 分别学习 MAC 地址。收到允许转发的帧时，交换机把 `(VID, 源 MAC) → 入站端口` 记入转发表（FDB），转发单播时用 `(VID, 目的 MAC)` 查表。即使已在 VLAN 100 学到某个 MAC，该地址在 VLAN 200 中仍可能是未知单播地址。[以太网的转发过程](01-ieee-802-3-ethernet.md#交换机如何转发帧) · [RFC 4363 第 5 节](https://www.rfc-editor.org/rfc/rfc4363.html#section-5)

交换机只能从该 VLAN 中允许转发的端口发出帧。已知单播按查表结果选择端口，广播和未知单播通常向除入站端口外的其他可转发端口泛洪。

交换机再按**出站端口和 VLAN** 决定帧的格式。配置为带标签发送（Tagged）时，帧中携带该 VLAN 的 VID。配置为无标签发送（Untagged）时，原来的 Length/Type 紧跟在源 MAC 之后。

### Access、Trunk 与 Native VLAN

交换机常把一组入站和出站规则合称为端口模式。下面是两种常见配置。[Cisco 的 Access 与 Trunk 端口说明](https://www.cisco.com/c/en/us/td/docs/switches/datacenter/nexus5000/sw/layer2/503_n1_1/Cisco_n5k_layer2_config_gd_rel_503_N1_1_chapter6.html)

- **接入端口（Access）** 通常连接普通主机，只承载一个数据 VLAN。主机发来的无标签帧按端口的 PVID 分类，发给主机的帧也不带标签。
- **干道端口（Trunk）** 可以在一条链路上承载多个 VLAN。端口的允许列表指定哪些 VLAN 可以通过，链路两端通常用标签中的 VID 区分各 VLAN。

有些 Trunk 配置允许一个 VLAN 的帧不带标签通过，称这个 VLAN 为 **Native VLAN**。在这种配置下，端口用该 VLAN 的 VID 作为 PVID 接收无标签帧，发送该 VLAN 的帧时也省略标签。Trunk 也可以配置为所有业务 VLAN 都带标签，并拒收无标签数据帧。

如果一端把 VLAN 100 的帧无标签发出，另一端却把无标签帧归入 VLAN 200，那么同一份广播就可能从 VLAN 100 进入 VLAN 200。因此，两端除了核对允许通过的 VLAN 列表，还要核对无标签帧的归属。

## 一份 ARP 请求经过两台交换机

沿用 [ARP 一节](04-arp.md#请求与应答)的主机 A 和 B。两台主机分别接在交换机 S1 和 S2 上，都属于 VLAN 100。主机 C 和 A 接在同一台交换机 S1 上，但 C 属于 VLAN 200。

```text
+------------------+                         +------------------+
| A       VLAN 100 |                         | B       VLAN 100 |
| 192.0.2.10/24    |                         | 192.0.2.20/24    |
+--------+---------+                         +--------+---------+
         | Access                                     | Access
         | PVID 100                                   | PVID 100
+--------+---------+                         +--------+---------+
|       p1         |          Trunk          |       p1         |
|   S1          p3 +=========================+ p3          S2   |
|       p2         |      VLAN 100, 200      |       p2         |
+--------+---------+                         +--------++--------+
         | Access                                     || Trunk
         | PVID 200                                   || VLAN 100, 200
+--------+---------+               +------------------++------------------+
| C       VLAN 200 |               |                   R                  |
| 198.51.100.20/24 |               | R.100   VLAN 100    192.0.2.1/24     |
+------------------+               | R.200   VLAN 200    198.51.100.1/24  |
                                   +--------------------------------------+
```

图中单线表示接入链路（Access）。主机收发无标签帧，交换机按图中标注的端口 PVID 确定入站帧所属的 VLAN。双线表示干道链路（Trunk）。S1 与 S2 之间、S2 与路由器 R 之间各有一条干道，都用标签区分 VLAN 100 和 VLAN 200。R 的两个子接口 R.100 和 R.200 分别接入这两个 VLAN。

S1 和 S2 只做二层转发，图中省略了与转发无关的管理 IP 地址。假设所有端口都处于转发状态，PCP 和 DEI 均为 0。

A 要向 B 发送 IPv4 数据报，邻居缓存中还没有 B 的地址映射。A 广播 ARP 请求，查询 `192.0.2.20` 的 MAC 地址。下表最后一列列出各条链路上从源 MAC 结束到 ARP 报文开始之间的字节。[RFC 826](https://www.rfc-editor.org/rfc/rfc826.html)

| 链路 | 端口的处理 | 源 MAC 之后的字节 |
| --- | --- | --- |
| A → S1 | S1 的 p1 按 PVID 把请求归入 VLAN 100。 | `08 06` |
| S1 → S2 | S1 从 p3 发出带 VLAN 100 标签的请求。p2 只属于 VLAN 200，C 收不到请求。 | `81 00 00 64 08 06` |
| S2 → B | S2 从 p3 收到请求，读出 VID 100，从 p1 向 B 发送无标签帧。 | `08 06` |
| S2 → R | S2 同时从 p2 向 R 发送带 VLAN 100 标签的副本。 | `81 00 00 64 08 06` |

四段链路上的目的 MAC 都是 `ff:ff:ff:ff:ff:ff`，源 MAC 都是 A 的 `02:00:00:00:00:0a`，ARP 请求的内容也相同。S2 发出的两个副本，一个有标签，一个没有，**两者都属于 VLAN 100**。

B 向 A 单播 ARP 应答时，两台交换机已经从请求中学到了 A 的位置。S2 在 VLAN 100 查到 A 位于 p3，于是给应答加上 VLAN 100 标签，通过 p3 发往 S1。S1 查到 A 位于 p1，移除标签后发给 A。两台交换机也从应答的源 MAC 学到了 B 的位置。

| VLAN 100 中的 MAC 地址 | S1 学到的端口 | S2 学到的端口 |
| --- | --- | --- |
| A（`02:00:00:00:00:0a`） | p1 | p3 |
| B（`02:00:00:00:00:0b`） | p3 | p1 |

## 不同 VLAN 之间如何通信

现在让 A 向 C（`198.51.100.20/24`）发送 IPv4 数据报。虽然两台主机都接在 S1 上，S1 不能把 VLAN 100 的帧直接桥接到 VLAN 200。这次通信要经过 L3 网络层（Network Layer）的路由转发。

路由器 R 在同一个物理端口上为两个 VLAN 分别设置了子接口。R.100 的地址为 `192.0.2.1/24`，R.200 的地址为 `198.51.100.1/24`。假设 A 的默认网关是 `192.0.2.1`，R 允许两个子网之间的流量通过，不做地址转换。[通过 802.1Q 子接口在 VLAN 之间路由](https://www.cisco.com/c/en/us/support/docs/lan-switching/inter-vlan-routing/14976-50.html)

1. A 查路由得到下一跳 `192.0.2.1`。它在 VLAN 100 内用 ARP 查询 R.100 的 MAC，把数据帧发给 R。帧内的目的 IP 是 C 的 `198.51.100.20`。[RFC 1122 第 3.3.1 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-3.3.1)
2. R 从 R.100 收到帧，取出 IPv4 数据报，查到目的网段 `198.51.100.0/24` 直连 R.200。若没有 C 的邻居缓存条目，R 在 VLAN 200 内另发一份 ARP 请求，查询 `198.51.100.20` 的 MAC。
3. R 将 IPv4 的 TTL 减 1，更新首部校验和，再用 R.200 的 MAC 和 C 的 MAC 重新封装。新帧带着 VLAN 200 标签经 S2 回到 S1。S1 移除标签，从 p2 发给 C。[RFC 1812 第 5.2.1 节](https://www.rfc-editor.org/rfc/rfc1812.html#section-5.2.1) · [第 5.3.1 节](https://www.rfc-editor.org/rfc/rfc1812.html#section-5.3.1)

设 A 发出时 TTL 为 64。在 S1 和 S2 之间的同一条干道链路上，可以先后看到这份数据报向两个方向传输。

| 方向 | C-Tag 与 EtherType | 源 MAC → 目的 MAC | 源 IP → 目的 IP | TTL |
| --- | --- | --- | --- | --- |
| S1 → S2 | `81 00 00 64 08 00` | A → R.100 | `192.0.2.10` → `198.51.100.20` | 64 |
| S2 → S1 | `81 00 00 c8 08 00` | R.200 → C | `192.0.2.10` → `198.51.100.20` | 63 |

VLAN 划分二层广播域，主机根据 IPv4 子网前缀判断目的地址是否在本地链路上。如果把 C 的地址改成 `192.0.2.30/24`，仍让它留在 VLAN 200，A 就会把这个地址视为直连目标，直接在 VLAN 100 内广播 ARP 请求。C 收不到这份请求。如果也没有设备代为应答，A 的地址解析就会失败。[RFC 1027 对代理 ARP 的说明](https://www.rfc-editor.org/rfc/rfc1027.html)
