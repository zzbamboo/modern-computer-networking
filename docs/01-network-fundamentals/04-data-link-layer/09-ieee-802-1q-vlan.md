---
description: VLAN（虚拟局域网）将一个二层网络划分为多个广播域。IEEE 802.1Q 标签中的 VLAN ID 让多个 VLAN 共用一条 Trunk 链路。QinQ 再加一层标签，区分使用相同 VLAN ID 的不同客户。
---

# IEEE 802.1Q VLAN：虚拟局域网与 QinQ

VLAN（Virtual Local Area Network，虚拟局域网）把一个交换网络划分成多个独立的广播域。同一 VLAN 的主机可以接在不同的交换机上。多个 VLAN 共用一条以太网链路时，接收端可以通过 IEEE 802.1Q 标签区分这些 VLAN 的帧。[IEEE 802.1Q-2022](https://1.ieee802.org/maintenance/p802-1q-rev/)

## IEEE 802.1Q 帧格式

下图展示带一个客户 VLAN 标签（Customer VLAN Tag，C-Tag）的以太网帧。标签占 4 字节，插在源 MAC 和原来的 [Length/Type](03-ieee-802-3-ethernet.md#length-type-与-ethernet-ii) 之间。图上方是从目的 MAC 开始计算的字节偏移，`N` 是数据与填充的总字节数。[RFC 9542 第 3 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-3) · [IEEE 802.1Q 标签格式](https://www.ieee802.org/1/files/public/docs2020/dk-fedyk-dot1aedk-vlan-discussion-0320-v01.pdf#page=6)

```text
0         6         12     14     16            18               18+N
+---------+---------+------+------+-------------+----------------+-----+
| Dst MAC | Src MAC | TPID | TCI  | Length/Type | Data + Padding | FCS |
| 6 B     | 6 B     | 2 B  | 2 B  | 2 B         | N B            | 4 B |
+---------+---------+------+------+-------------+----------------+-----+
                    |<-- C-Tag -->|
```

目的 MAC 和源 MAC 仍分别标识帧的接收方和发送方。接收端在偏移 `12` 处读到 `81 00`，就按 C-Tag 解析接下来的两个字节，再从偏移 `16` 处读取原来的长度或类型。例如，该处的 `08 06` 表示从偏移 `18` 开始的是 [ARP](06-arp.md) 报文，`08 00` 则表示 IPv4 数据报。[IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml)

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

## VLAN 与广播域

假设主机 A、B 属于 VLAN 100，C 属于 VLAN 200。A 发出广播帧时，交换机只在 VLAN 100 内[泛洪](02-layer-2-switching.md#帧的转发、过滤与泛洪)。即使 C 就接在 A 旁边的端口上，它也收不到这份广播。只要 VLAN 100 跨交换机连通，接在另一台交换机上的 B 就能收到。

**帧属于哪个 VLAN，与链路上能否看到标签是两个问题。** 在只承载一个 VLAN 的接入链路上，交换机可以根据入站端口确定 VLAN。多个 VLAN 共用一条链路时，标签让对端能区分它们。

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

以独立 VLAN 学习（Independent VLAN Learning，IVL）为例，交换机按 VLAN 分别学习 MAC 地址。收到允许转发的帧时，交换机把 `(VID, 源 MAC) → 入站端口` 记入转发表（FDB），转发单播时用 `(VID, 目的 MAC)` 查表。即使已在 VLAN 100 学到某个 MAC，该地址在 VLAN 200 中仍可能是未知单播地址。[二层交换机的转发过程](02-layer-2-switching.md#帧的转发、过滤与泛洪) · [RFC 4363 第 5 节](https://www.rfc-editor.org/rfc/rfc4363.html#section-5)

交换机只能从该 VLAN 中允许转发的端口发出帧。已知单播按查表结果选择端口，广播和未知单播通常向除入站端口外的其他可转发端口泛洪。

交换机再按**出站端口和 VLAN** 决定帧的格式。配置为带标签发送（Tagged）时，帧中携带该 VLAN 的 VID。配置为无标签发送（Untagged）时，原来的 Length/Type 紧跟在源 MAC 之后。

## Access、Trunk 与 Native VLAN

交换机常把一组入站和出站规则合称为端口模式。下面是两种常见配置。[Cisco 的 Access 与 Trunk 端口说明](https://www.cisco.com/c/en/us/td/docs/switches/datacenter/nexus5000/sw/layer2/503_n1_1/Cisco_n5k_layer2_config_gd_rel_503_N1_1_chapter6.html)

- **接入端口（Access）** 通常连接普通主机，只承载一个数据 VLAN。主机发来的无标签帧按端口的 PVID 分类，发给主机的帧也不带标签。
- **干道端口（Trunk）** 可以在一条链路上承载多个 VLAN。端口的允许列表指定哪些 VLAN 可以通过，链路两端通常用标签中的 VID 区分各 VLAN。

有些 Trunk 配置允许一个 VLAN 的帧不带标签通过，称这个 VLAN 为 **Native VLAN**。在这种配置下，端口用该 VLAN 的 VID 作为 PVID 接收无标签帧，发送该 VLAN 的帧时也省略标签。Trunk 也可以配置为所有业务 VLAN 都带标签，并拒收无标签数据帧。

如果一端把 VLAN 100 的帧无标签发出，另一端却把无标签帧归入 VLAN 200，那么同一份广播就可能从 VLAN 100 进入 VLAN 200。因此，两端除了核对允许通过的 VLAN 列表，还要核对无标签帧的归属。

## 一份 ARP 请求经过两台交换机

主机 A 和 B 分别接在交换机 S1 和 S2 的 p1 端口上，都属于 VLAN 100。主机 C 接在 S1 的 p2 端口上，属于 VLAN 200。A 广播 ARP 请求时，为什么接在另一台交换机上的 B 能收到请求，和 A 接在同一台交换机上的 C 却收不到？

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

## QinQ 与运营商桥接

两家客户都用 VLAN 100 连接各自的两个站点。帧经过同一条运营商链路时，单看 VLAN 100 就无法区分它们。QinQ（802.1Q-in-802.1Q）在客户的 [VLAN 标签](#标签的字段)外再加一个服务 VLAN 标签，让两家客户可以保留各自的 VLAN 编号。IEEE 802.1ad 作为 IEEE 802.1Q 的修正案引入了运营商桥接（Provider Bridging），随后收录在 IEEE 802.1Q-2011 中。[IEEE 802.1ad](https://www.ieee802.org/1/pages/802.1ad.html) · [IEEE 802.1 桥接教程，第 69 页](https://www.ieee802.org/802_tutorials/2013-03/8021-IETF-tutorial-final.pdf#page=69)

### 双层 VLAN 帧格式

从源 MAC 往后读，先是运营商添加的服务 VLAN 标签（Service VLAN Tag，S-Tag），再是原有的客户 VLAN 标签（Customer VLAN Tag，C-Tag）。下图上方标出从目的 MAC 开始计算的字节偏移，`N` 是数据与填充的总字节数。[RFC 7133 第 6 节图 2](https://www.rfc-editor.org/rfc/rfc7133.html#section-6)

```text
0         6         12      16      20            22               22+N
+---------+---------+-------+-------+-------------+----------------+-----+
| Dst MAC | Src MAC | S-Tag | C-Tag | Length/Type | Data + Padding | FCS |
| 6 B     | 6 B     | 4 B   | 4 B   | 2 B         | N B            | 4 B |
+---------+---------+-------+-------+-------------+----------------+-----+
```

帧中只有一对 MAC 地址。`Dst MAC` 和 `Src MAC` 仍是客户帧的目的地址和源地址。原来的 [Length/Type](03-ieee-802-3-ethernet.md#length-type-与-ethernet-ii) 移到偏移 `20`，表示数据长度（不含填充）或后续协议的 EtherType。数据从偏移 `22` 开始，短帧在数据之后添加必要的填充。

### S-Tag 与 C-Tag 的字段

外层和内层都沿用[单标签的字段布局](#标签的字段)，各有 2 字节 TPID 和 2 字节 TCI。下图每行 16 位，左侧为字节偏移。[RFC 7133 附录 A 图 A-4](https://www.rfc-editor.org/rfc/rfc7133.html#appendix-A) · [IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml)

```text
       15  14  13  12  11  10   9   8   7   6   5   4   3   2   1   0
      +---------------------------------------------------------------+
12    |                     S-Tag TPID (0x88a8)                       |
      +-----------+---+-----------------------------------------------+
14    |    PCP    |DEI|                     S-VID                     |
      +-----------+---+-----------------------------------------------+
16    |                     C-Tag TPID (0x8100)                       |
      +-----------+---+-----------------------------------------------+
18    |    PCP    |DEI|                     C-VID                     |
      +-----------+---+-----------------------------------------------+
```

| 标签 | TPID | TCI 低 12 位 | PCP 和 DEI |
| --- | --- | --- | --- |
| 外层 S-Tag | `0x88a8` | S-VID 标识运营商网络中的服务 VLAN（S-VLAN）。 | 运营商可按外层的优先级和丢弃资格调度或丢弃帧。 |
| 内层 C-Tag | `0x8100` | C-VID 标识客户网络中的客户 VLAN（C-VLAN）。 | 客户可独立设置优先级和丢弃资格。 |

两层 VID 都用 `1`–`4094` 标识 VLAN。运营商可以把不同客户使用的同一个 C-VID 映射到不同的 S-VLAN。

### 从报文字节读出两层标签

下面的以太网帧带有两层 VLAN 标签。跳过目的 MAC 和源 MAC，从偏移 `12` 开始，依次读出五个 16 位整数。

```text
              S-Tag         C-Tag
         +-------------+-------------+-----------+
Field    | TPID  TCI   | TPID  TCI   | EtherType |
Offset   | 12    14    | 16    18    | 20        |
Hex      | 88 a8 00 c8 | 81 00 00 64 | 08 00     |
         +-------------+-------------+-----------+
```

外层 TCI 为 `0x00c8`，S-VID 为 200。内层 TCI 为 `0x0064`，C-VID 为 100。两层的 PCP 和 DEI 都为 0。最后的 `08 00` 才表明后面是 IPv4 数据报。

两层标签的优先级可以不同。假设运营商为这项业务指定 PCP 3，客户发来的帧带有 PCP 5 和 DEI 1。下面两行分别列出两层 TCI 的高 4 位和低 12 位。

```text
         TCI      PCP   DEI        VID
S-Tag   60 c8     011    0    0000 1100 1000
C-Tag   b0 64     101    1    0000 0110 0100
```

分别取低 12 位，`0x60c8 & 0x0fff = 200`，`0xb064 & 0x0fff = 100`。两层 VLAN 编号都没变。运营商移除外层标签后，客户仍能读到内层的 PCP 5 和 DEI 1。

### 运营商如何选择 S-VLAN

运营商边缘交换机（Provider Edge，PE）收到客户帧后，先按接入规则确定 S-VLAN。向运营商网络发送时，PE 在客户帧的源 MAC 和 C-Tag 之间插入 S-Tag（Push）。对端 PE 向客户交付时移除 S-Tag（Pop），保留原来的 C-Tag。下面讨论这种透明传送客户标签的方式。[RFC 6246 第 3 节图 2](https://www.rfc-editor.org/rfc/rfc6246.html#section-3) · [第 4.1 节](https://www.rfc-editor.org/rfc/rfc6246.html#section-4.1)

图的左侧和右侧分别代表两座城市。上方的客户边缘交换机（Customer Edge，CE）CE1 和 CE2 属于客户甲，下方的 CE3 和 CE4 属于客户乙。中间一排的三台交换机都属于运营商。PE1 和 PE2 分别接入两座城市的客户，核心交换机 P 在两台 PE 之间转发帧。

```text
         A                                               B
         .                                               .
         .                                               .
+--------+--------+                             +--------+--------+
|   客户甲 CE1    |                             |   客户甲 CE2    |
|  C-VID 100,101  |                             |  C-VID 100,101  |
+--------+--------+                             +--------+--------+
         |                                               |
+--------+--------+                             +--------+--------+
|  p1  S-VID 200  |                             |  p1  S-VID 200  |
|                 |     +-----------------+     |                 |
|   运营商 PE1    |     |    运营商 P     |     |   运营商 PE2    |
|              p3 +=====+  S-VID 200,300  +=====+ p3              |
|                 |     +-----------------+     |                 |
|  p2  S-VID 300  |                             |  p2  S-VID 300  |
+--------+--------+                             +--------+--------+
         |                                               |
+--------+--------+                             +--------+--------+
|   客户乙 CE3    |                             |   客户乙 CE4    |
|    C-VID 100    |                             |    C-VID 100    |
+-----------------+                             +-----------------+
```

CE 框内的 C-VID 表示客户在接入链路上使用的 VLAN 编号。PE 框内 p1、p2 旁的 S-VID 表示运营商为该端口分配的服务 VLAN。P 框内的两个 S-VID 表示两家客户共用这段网络，每帧只携带其中一个 S-VID。

- **点线（`.`）连接主机和 CE。** 主机 A 和 B 分别接在 CE1 和 CE2 的接入端口上。两个端口的 PVID 都是 100，主机收发无标签帧。图中省略了客户乙的主机。
- **竖线（`|`）连接 CE 和 PE。** 每帧带一个 C-Tag。两台 PE 的 p1 都接客户甲，允许 C-VLAN 100 和 101 通过。p2 都接客户乙，只承载 C-VLAN 100。两家客户可以在各自的链路上使用相同的 C-VID。
- **双线（`===`）连接 PE 和运营商内部的交换机 P。** 两台 PE 都通过 p3 收发双标签帧。P 按外层 S-VID 区分两家客户的流量，在对应的 S-VLAN 内按目的 MAC 转发，保留内层 C-Tag。

**基本 QinQ** 按接入端口选择 S-VLAN。假设 CE1 和 CE3 各向对端站点发送一帧，两帧的 C-VID 都是 100。PE1 从 p3 发出这两帧时，给来自 p1 的帧添加 S-VID 为 200 的外层标签，给来自 p2 的帧添加 S-VID 为 300 的外层标签。

PE2 从 p3 收到这两帧后，把 S-VLAN 200 的帧从 p1 交给 CE2，把 S-VLAN 300 的帧从 p2 交给 CE4。交付前，PE2 只移除外层标签，因此 CE2 和 CE4 读到的 C-VID 都是 100。反方向传输时，由 PE2 添加外层标签，PE1 移除外层标签。

下表列出两家客户的帧经过 PE1 时标签字节的变化，假设两层的 PCP 和 DEI 都为 0。

| 客户 | PE 入站端口 | 客户链路上的标签 | 运营商链路上的标签（从外到内） |
| --- | --- | --- | --- |
| 甲 | p1 | `81 00 00 64` | `88 a8 00 c8` `81 00 00 64` |
| 甲 | p1 | `81 00 00 65` | `88 a8 00 c8` `81 00 00 65` |
| 乙 | p2 | `81 00 00 64` | `88 a8 01 2c` `81 00 00 64` |

前两行的外层标签相同，客户甲的两个 VLAN 可以共用一个 S-VLAN。第一行和第三行的内层标签相同，运营商仍能用外层的 200 和 300 区分两家客户。

**选择性 QinQ**（也称灵活 QinQ）可以同时按入站端口和 C-VID 选择 S-VLAN。例如，运营商可以把 `(p1, 100)` 映射到 S-VLAN 200，把 `(p1, 101)` 映射到 S-VLAN 201，分别配置这两个 S-VLAN 能到达哪些站点。客户收到的帧仍带原来的 C-VID。[基本 QinQ 与灵活 QinQ](https://info.support.huawei.com/info-finder/encyclopedia/zh/QinQ.html)

### 一份 ARP 请求如何穿过运营商网络

在上图的基本 QinQ 配置中，A（`192.0.2.10/24`）和 B（`192.0.2.20/24`）分别接入客户甲两个站点的 C-VLAN 100。A 广播 ARP 请求，查询 B 的 MAC 地址。下表列出从源 MAC 之后到 ARP 报文之前的全部字节。

| 链路 | 源 MAC 之后的字节 | 接收端的处理 |
| --- | --- | --- |
| A → CE1 | `08 06` | CE1 按接入端口的 PVID 把请求归入 C-VLAN 100。 |
| CE1 → PE1 | `81 00 00 64 08 06` | PE1 从 p1 收到请求，归入 S-VLAN 200。 |
| PE1 → P | `88 a8 00 c8 81 00 00 64 08 06` | P 读出 S-VID 200，在这个 S-VLAN 内泛洪。 |
| P → PE2 | `88 a8 00 c8 81 00 00 64 08 06` | PE2 选择属于 S-VLAN 200 的 p1，发出前移除外层标签。 |
| PE2 → CE2 | `81 00 00 64 08 06` | CE2 读出 C-VID 100，向 B 所在的接入端口发送无标签帧。 |
| CE2 → B | `08 06` | B 发现请求查询的是自己的 IPv4 地址，向 A 单播应答。 |

六段链路上的目的 MAC 都是 `ff:ff:ff:ff:ff:ff`，源 MAC 都是 A 的 `02:00:00:00:00:0a`。PE1 和 PE2 的 p2 只属于 S-VLAN 300，CE3 和 CE4 收不到这份广播。CE2 虽然也承载 C-VLAN 101，但收到的帧带有 C-VID 100，因此它不会向只属于 C-VLAN 101 的端口转发请求。

### 应答如何找到回程端口

假设各交换机都采用[独立 VLAN 学习](#mac-地址学习与出站标记)（IVL）。请求经过时，CE 在 C-VLAN 100 中学习 A 的源 MAC，PE 和 P 在 S-VLAN 200 中学习同一个地址。B 应答时，帧的目的 MAC 就是 A 的地址，各台交换机可以直接用刚学到的条目转发。

| 交换机 | 查找 A 时使用的键 | 应答的出站端口 |
| --- | --- | --- |
| CE2 | `(C-VID 100, A 的 MAC)` | 通往 PE2 的端口 |
| PE2 | `(S-VID 200, A 的 MAC)` | p3 |
| P | `(S-VID 200, A 的 MAC)` | 通往 PE1 的端口 |
| PE1 | `(S-VID 200, A 的 MAC)` | p1 |
| CE1 | `(C-VID 100, A 的 MAC)` | 通往 A 的端口 |

### 两层 VID 与 MAC 地址学习

在上面的基本 QinQ 配置中，PE 和 P 按 **S-VID 和客户 MAC 地址** 查转发表（FDB）。即使客户乙也使用 A 的 MAC 地址，PE2 仍能分别保存 `(200, A 的 MAC)` 和 `(300, A 的 MAC)` 两条记录。

现在假设客户甲在 CE2 上接入了另一台主机。它属于 C-VLAN 101，MAC 地址恰好与 A 相同。它发出一份广播后，CE2 和 PE2 学到的结果有何不同？

1. CE2 在 C-VLAN 101 中学习新主机的位置，C-VLAN 100 中指向 A 的条目保持不变。
2. PE2 从 p1 收到广播。由于两个 C-VLAN 都映射到 S-VLAN 200，PE2 把 `(200, A 的 MAC)` 的出站端口从 p3 更新为 p1。
3. B 再向 A 发送单播帧时，CE2 仍把帧发给 PE2。PE2 从 p1 收到帧，查到的出站端口也是 p1，于是停止转发，A 就收不到这帧。[二层交换机的转发过程](02-layer-2-switching.md#帧的转发、过滤与泛洪) · [Cisco 对 QinQ 地址学习的说明](https://www.cisco.com/c/en/us/td/docs/dcn/nx-os/nexus9000/104x/configuration/interfaces/cisco-nexus-9000-series-nx-os-interfaces-configuration-guide-release-104x/m_configuring_q-in-q_vlan_tunnels_9x.pdf#page=8)

两层标签共有 `4094 × 4094` 种可用的 VID 组合，但这里的运营商交换机只按外层 VID 划分学习和泛洪范围。采用前面的选择性 QinQ，把 C-VLAN 101 单独映射到 S-VLAN 201，PE2 就可以在 S-VLAN 200 和 201 中分别学习这个 MAC 地址。

### 如何判断标签层数

`0x88a8` 只标识当前的 S-Tag。读完它的 TCI，还要检查接下来的两个字节，才能知道帧里有没有 C-Tag。假设 PE1 允许 p1 接收无标签帧，并且只添加 S-Tag。对于直接承载 IPv4 的帧，P 可能看到以下两种格式。[RFC 7133 附录 A 图 A-3 和图 A-4](https://www.rfc-editor.org/rfc/rfc7133.html#appendix-A)

| PE1 收到的帧 | P 收到的帧（从偏移 `12` 开始） | IPv4 首部的起始偏移 |
| --- | --- | --- |
| 无标签 | `88 a8 00 c8 08 00` | `18` |
| 带 C-VLAN 100 标签 | `88 a8 00 c8 81 00 00 64 08 00` | `22` |

有些设备还支持内外两层 TPID 都用 `0x8100`。例如，`81 00 00 c8 81 00 00 64 08 00` 同样带有两层标签。此时要结合标签的位置和端口配置判断哪一层由运营商处理。链路两端需要对外层 TPID 的取值达成一致，否则接收端可能无法识别预期的 S-VLAN。[Junos 的 QinQ 标签处理](https://www.juniper.net/documentation/us/en/software/junos/multicast-l2/topics/topic-map/q-in-q.html)

## VLAN、QinQ 与 MTU

帧校验序列（FCS）覆盖从目的 MAC 到数据与填充末尾的所有字节，包括标签。交换机插入、移除或改写标签后，要根据出站帧的内容重新计算 FCS。[802.1Q 封装与 FCS](https://www.cisco.com/c/en/us/support/docs/lan-switching/8021q/17056-741-4.html)

以 Ethernet II 直接承载 1500 字节的 IP 数据报为例。沿用 A 到 B 的路径，从目的 MAC 算到 FCS，各段链路需要支持的帧长如下。[IEEE 802.3 帧长说明](https://www.ieee802.org/3/as/public/0607/802.3as_overview.pdf#page=15)

| 链路 | 标签 | 帧长（含 FCS） |
| --- | --- | --- |
| A → CE1、CE2 → B | 无 | `14 + 1500 + 4 = 1518` 字节 |
| CE1 → PE1、PE2 → CE2 | C-Tag | `18 + 1500 + 4 = 1522` 字节 |
| PE1 → P、P → PE2 | S-Tag 和 C-Tag | `22 + 1500 + 4 = 1526` 字节 |

只要各段链路都能承载表中的帧，IP MTU 就可以保持 1500 字节。如果 PE1 到 P 之间最多只允许 1522 字节（含 FCS），双标签帧最多能装下 `1522 - 22 - 4 = 1496` 字节的 IP 数据报。普通二层交换机不会对其中的 IP 数据报分片，因此短小的 ARP 请求和应答可以正常通过，承载 1500 字节数据报的帧却会因超长被丢弃。[QinQ 的 MTU 要求](https://www.juniper.net/documentation/us/en/software/junos/multicast-l2/topics/topic-map/q-in-q.html)

短帧还要考虑填充。无标签帧和单个 C-Tag 帧的最小帧长都是 64 字节，后者的数据与填充合计至少占 `64 - 18 - 4 = 42` 字节。以 28 字节的 ARP 报文为例，直接构造单标签帧时填充 14 字节就够了。如果交换机给一个已经填充到 64 字节的无标签帧插入标签，保留原来的 18 字节填充，发出的帧就有 68 字节。

核对设备的帧长限制时，要确认它是否计入 FCS。同一帧在链路上长 1526 字节，如果抓包保留了两层标签但省略了 FCS，记录的长度就是 1522 字节。[Wireshark 对以太网 FCS 的说明](https://wiki.wireshark.org/Ethernet)
