---
description: IEEE 802.2 LLC（逻辑链路控制）用源和目的服务访问点标识通信双方的上层实体，控制字段区分帧类型。采用 LLC/SNAP 封装时，接收端还可根据组织标识符和协议标识符确定上层协议。
---

# IEEE 802.2 LLC：逻辑链路控制

## LLC PDU 的格式

逻辑链路控制（Logical Link Control，LLC）位于 MAC 子层之上。目的 MAC 地址指定接收帧的站点，LLC 首部中的目的服务访问点（Service Access Point，SAP）指定站点内接收数据的协议实体。以太网和无线局域网都可以承载 LLC 协议数据单元（Protocol Data Unit，PDU）。

下图从 LLC 首部的第一个字节开始计数。控制字段的长度 `C` 为 1 或 2 字节，信息字段的长度 `N` 取决于 PDU 的用途和下层能承载的数据量。[ISO/IEC 8802-2 第 3 章](https://www.iso.org/standard/30174.html) · [LLC 帧格式](https://www.cisco.com/c/en/us/support/docs/ibm-technologies/logical-link-control-llc/12247-45.html)

```text
0        1        2           2+C                  2+C+N
+--------+--------+-----------+------------------------+
| DSAP   | SSAP   | Control   | Information            |
| 1 B    | 1 B    | C B       | N B                    |
+--------+--------+-----------+------------------------+
```

| 字段 | 含义 |
| --- | --- |
| DSAP（Destination Service Access Point） | 目的服务访问点，指定接收方的一个或一组 SAP。 |
| SSAP（Source Service Access Point） | 源服务访问点，标识发送方的 SAP，并区分命令与响应。 |
| Control | 控制字段，指明 PDU 的格式和功能。需要编号时，还携带序号。 |
| Information | 信息字段，可携带上层报文、协议标识或 LLC 自身的控制信息，也可以为空。 |

例如，`42 42 03` 后面可以直接跟生成树协议的报文，`aa aa 03` 后面还要读 5 字节的 SNAP 首部。两者的 Control 都是 `03`，接收端可以根据 DSAP 区分它们。

### DSAP 与 SSAP

两个地址字段的高 7 位都用于寻址，最低位的含义各不相同。下图按从高位到低位的顺序排列，最右边是第 0 位。[ISO/IEC 8802-2 第 3.3.1 节](https://www.iso.org/standard/30174.html)

```text
         7   6   5   4   3   2   1    0
       +---------------------------+-----+
DSAP   | Destination SAP address   | I/G |
       +---------------------------+-----+
SSAP   | Source SAP address        | C/R |
       +---------------------------+-----+
```

- **I/G（Individual/Group）** 为 `0` 时指向单个 SAP，为 `1` 时指向一组 SAP。特殊值 `DSAP=0xff` 指向相应 MAC 地址下所有活动的 SAP。目的 MAC 决定哪些站点接收帧，I/G 的作用范围限于站点内部。
- **C/R（Command/Response）** 为 `0` 时表示 LLC 命令，为 `1` 时表示 LLC 响应。例如，源 SAP 地址为 `0xaa` 时，命令的 SSAP 写成 `0xaa`，响应的 SSAP 写成 `0xab`。清除最低位就能得到同一个源 SAP 地址。

空 SAP 地址 `0x00` 指向 LLC 实体自身，可用于向对端 LLC 查询能力。文档和抓包工具通常按完整字节列出 SAP 地址，例如 `0x42`、`0xaa` 和 `0xfe`。

### Control 控制字段

**先读 Control 的第一个字节，就能确定首部在哪里结束。** 若最低位为 `0`，按 I 格式读两个字节。否则再看次低位，低两位为 `01` 时按 S 格式读两个字节，为 `11` 时按 U 格式读一个字节。[ISO/IEC 8802-2 第 5.2 节](https://www.iso.org/standard/30174.html)

```text
     Octet 1                             Octet 2
       7   6   5    4    3   2   1   0     7   6   5   4   3   2   1    0
     +-----------------------------+---+ +---------------------------+-----+
I    |             N(S)            | 0 | |            N(R)           | P/F |
     +-----------------+-------+---+---+ +---------------------------+-----+
S    | 0   0   0    0  | S   S | 0   1 | |            N(R)           | P/F |
     +-----------+-----+-------+-------+ +---------------------------+-----+
U    | M   M   M | P/F | M   M | 1   1 |
     +-----------+-----+-------+-------+
```

### I 帧、S 帧与 U 帧

- **I 帧（Information）** 传送带编号的数据。第一个字节的高 7 位是本帧发送序号 `N(S)`，第二个字节的高 7 位是发送方期望从对端收到的下一个序号 `N(R)`。两个方向独立编号，序号从 `0` 到 `127` 循环。
- **S 帧（Supervisory）** 只做监督控制，保留 `N(R)`，没有 `N(S)` 和信息字段。第一个字节的高 4 位固定为零，第 3、2 位选择监督功能。整个字节为 `0x01` 表示可以继续接收（RR），`0x05` 表示暂时忙（RNR），`0x09` 要求从 `N(R)` 起重传（REJ）。
- **U 帧（Unnumbered）** 没有上述两个序号。第 7–5 位和第 3–2 位合起来是 5 个功能位 `M`，用来区分无编号信息（UI）、交换标识（XID）、链路测试（TEST）等功能。常见的 `0x03` 即二进制 `00000011`，表示 UI 命令。

**P/F** 在命令中读作轮询位（Poll），在响应中读作终结位（Final）。I 帧和 S 帧把它放在第二个字节的第 0 位，U 帧放在第一个字节的第 4 位。例如，发送方用 `P=1` 的 TEST 命令请求对端响应，对端在相应的 TEST 响应中置 `F=1`。UI 命令的 P 位固定为 `0`。[RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html#page-6)

以控制字段 `06 0a` 为例，`0x06` 的最低位为 `0`，所以这是 I 帧。两个字节分别右移一位得到 `N(S)=3`、`N(R)=5`。这表示本帧的发送序号为 `3`，发送方已按序收到对端发来的序号为 `4` 的 I 帧，接下来期望收到序号为 `5` 的 I 帧。

## LLC 提供的服务

I、S、U 描述控制字段的格式，Type 1、Type 2、Type 3 则描述两个 LLC 实体如何交换数据。三种服务的区别在于是否先建立连接，以及 LLC 是否负责确认数据。

[IEEE 于 2010 年撤销了 802.2 标准](https://www.ieee802.org/2/)。本节沿用 IEEE 802.2 LLC 这一名称，三种服务的定义和过程见 [ISO/IEC 8802-2:1998 第 4、6–8 章](https://www.iso.org/standard/30174.html)。

### Type 1 无确认无连接服务

发送方可以直接用 UI 命令交付一份报文，无需先建立连接。接收方的 LLC 不为这份数据发送确认，发送方的 LLC 也不负责重传。以 [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html#page-5) 的常用封装为例，IPv4 数据报和 ARP 报文都可以放进 UI 帧。

Type 1 还允许双方用 XID 交换支持的服务和接收窗口等信息，用 TEST 检查对端能否回送数据。例如，假设两端使用 SAP `0xaa`，以下两行从 DSAP 开始，最后两个字节是测试数据。

```text
             DSAP  SSAP  Control  Information
TEST cmd      aa    aa     f3       12 34
TEST rsp      aa    ab     f3       12 34
```

两行的 Control 都是 `f3`。接收端根据 SSAP 的 C/R 位区分命令与响应。虽然 DSAP 都是 `aa`，这里的 Information 是测试数据，不能按 SNAP 首部读取。[RFC 1042 对 XID 和 TEST 的说明](https://www.rfc-editor.org/rfc/rfc1042.html#page-6)

### Type 2 面向连接服务

双方先建立数据链路连接，再用 I 帧传送数据。接收方可以在反向的 I 帧中捎带确认，也可以单独发送 S 帧。例如，A 从序号 `0` 开始连续向 B 发送三个 I 帧。B 按序收到后，若暂无数据要发给 A，可以回复控制字段为 `01 06` 的 RR 帧。`N(R)=3` 一次确认了序号 `0`、`1`、`2` 的三个 I 帧。[LLC Type 2 的连接与确认过程](https://www.cisco.com/c/en/us/support/docs/ibm-technologies/logical-link-control-llc/12247-45.html)

### Type 3 有确认无连接服务

双方无需建立连接。发送方使用 U 格式的 AC0 或 AC1 命令，接收方用对应的响应报告传送状态。新命令交替使用 AC0 和 AC1，超时重传保留原编号，接收方据此识别重复命令。

响应的 Information 字段以 1 字节的状态码开头，低 4 位报告命令方向的数据传送结果，高 4 位报告响应方向的数据传送结果。命令中 `P=0` 表示只请求返回状态，`P=1` 表示还请求对端在状态码之后携带数据。[ISO/IEC 8802-2 第 5.4.3、8.5 节](https://www.iso.org/standard/30174.html)

## SNAP 子网访问协议

### SNAP 首部格式

子网访问协议（Subnetwork Access Protocol，SNAP）用一个 SAP 承载多种协议。对于下面的 UI 帧，`aa aa 03` 是 3 字节的 LLC 首部，接下来的 5 字节是 SNAP 首部。**从 LLC 的角度看，SNAP 首部也在 Information 字段内。** [RFC 9542 第 3 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-3)

```text
0      1      2         3          6       8
+------+------+---------+----------+-------+----------------+
| DSAP | SSAP | Control | OUI      | PID   | Payload        |
| aa   | aa   | 03      | 3 B      | 2 B   | ...            |
+------+------+---------+----------+-------+----------------+
|<------ LLC (3 B) ---->|<-- SNAP (5 B) -->|
```

### OUI 与 PID

- **OUI（Organizationally Unique Identifier，组织唯一标识符）** 占 3 字节，决定接下来的协议编号由谁分配。
- **PID（Protocol Identifier，协议标识符）** 占 2 字节，按高字节在前的顺序读取。OUI 为 `00 00 00` 时，PID 按 [EtherType](03-ieee-802-3-ethernet.md#ethernet-ii-的-ethertype-速查表) 解释，例如 `08 00` 表示 IPv4。OUI 为 `00 00 0c` 时，按 Cisco 分配的编号解释，例如 `20 00` 表示 Cisco 发现协议（CDP）。

### LLC/SNAP 协议速查表

下表只列 UI 帧，所有字节均用十六进制表示。先匹配 LLC 首部。若为 `aa aa 03`，再合起来查 OUI 和 PID。表中“—”表示帧中没有相应字段。[IEEE 802.1 工作组的 LLC 地址说明](https://www.ieee802.org/1/files/public/docs2020/maint-seaman-protocol-ids-in-std-802-0520-v01.pdf#page=7) · [Cisco 控制协议编号表](https://www.cisco.com/c/en/us/support/docs/switches/catalyst-6500-series-switches/24330-185.html)

| LLC 首部 | SNAP OUI | SNAP PID | 后续内容 |
| --- | --- | --- | --- |
| `42 42 03` | — | — | [STP、RSTP 或 MSTP 的 BPDU](10-stp.md#bpdu-的以太网封装)。 |
| `fe fe 03` | — | — | ISO 网络层协议，下一字节为 [`0x83`](https://www.rfc-editor.org/rfc/rfc7356.html#section-3.1) 时为 [IS-IS](../05-network-layer/11-is-is.md)。 |
| `aa aa 03` | `00 00 00` | `08 00` | [IPv4](../05-network-layer/03-ipv4.md) 数据报。 |
| `aa aa 03` | `00 00 00` | `08 06` | [ARP](06-arp.md) 请求或应答。 |
| `aa aa 03` | `00 00 00` | `86 dd` | [IPv6](../05-network-layer/04-ipv6.md) 数据报。 |
| `aa aa 03` | `00 00 0c` | `01 0b` | Cisco PVST+ 或 Rapid PVST+ 按 VLAN 发送的 BPDU。 |
| `aa aa 03` | `00 00 0c` | `20 00` | Cisco CDP 邻居发现报文。 |
| `aa aa 03` | `00 00 0c` | `20 03` | Cisco VTP 报文，用于分发 VLAN 配置信息。 |
| `aa aa 03` | `00 00 0c` | `20 04` | Cisco DTP 报文，用于协商中继链路（Trunk）。 |

## LLC 在实际协议中的应用

### IEEE 802.3 与 LLC/SNAP

用 LLC/SNAP 在以太网上发送一份 100 字节的 IPv4 数据报。下图从无标签[以太网帧的 Length/Type 字段](03-ieee-802-3-ethernet.md#length-type-与-ethernet-ii)开始，偏移从目的 MAC 地址的第一个字节算起。[RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

```text
         |<----- LLC (3 B) ----->|<--- SNAP (5 B) -->|
12       14     15     16        17         20       22
+--------+------+------+---------+----------+--------+---------------+
| Length | DSAP | SSAP | Control |   OUI    |  PID   | IPv4 datagram |
| 00 6c  |  aa  |  aa  |   03    | 00 00 00 | 08 00  |     100 B     |
+--------+------+------+---------+----------+--------+---------------+
```

1. 偏移 `12` 处的 `00 6c` 等于十进制的 108，在长度范围内。接收端从偏移 `14` 开始取出 108 字节。
2. LLC 首部为 `aa aa 03`，接收端继续读取偏移 `17` 处的 SNAP 首部。`00 00 00` 指示按 EtherType 解释接下来的 `08 00`，由此识别出 IPv4。
3. 去掉 LLC 和 SNAP 首部，还剩 `108 - 3 - 5 = 100` 字节。偏移 `22` 就是 IPv4 首部的起点。

### IEEE 802.11 与 LLC/SNAP

笔记本通过无线接入点（AP）向有线侧的网关发送一份 100 字节的 IPv4 数据报。假设笔记本发出的是未加密、未分片的三地址数据帧，没有 QoS Control 和 HT Control。此时 MAC 首部占 24 字节，帧体一开始就是 LLC 首部。这里没有以太网的 Length/Type 字段。[IEEE 802.11 帧格式](04-ieee-802-11-wlan.md#_802-11-mac-帧的格式) · [IEEE 802.1 工作组的有线与无线桥接说明](https://www.ieee802.org/1/files/public/docs2012/new-nfinn-wired-wireless-bridges-0612-v01.pdf#page=38)

```text
0                 24         27               32
+-----------------+----------+----------------+---------------+-----+
| 802.11 MAC      | LLC      | SNAP           | IPv4 datagram | FCS |
| 24 B            | aa aa 03 | 00 00 00 08 00 | 100 B         | 4 B |
+-----------------+----------+----------------+---------------+-----+
```

无线侧的 IPv4 首部从偏移 `24 + 3 + 5 = 32` 开始。AP 桥接到使用 Ethernet II 的有线侧时，把 SNAP 中的 `08 00` 写入以太网的 EtherType 字段，接着就是原来的 IPv4 数据报。无线一跳可以用 802.11 MAC 的 ACK 确认收帧，LLC 仍然使用无确认的 Type 1 服务。

### STP 与 LLC

再看一帧[经典 STP 的配置 BPDU](10-stp.md#bpdu-的以太网封装)。从无标签以太网帧的偏移 `12` 开始，接收端读到以下字节。

```text
12       14         17              52        60
+--------+----------+---------------+---------+-----+
| Length | LLC      | Config BPDU   | Padding | FCS |
| 00 26  | 42 42 03 | 35 B          | 8 B     | 4 B |
+--------+----------+---------------+---------+-----+
```

目的 SAP `0x42` 已经标识网桥生成树协议，UI 命令的 Information 字段直接放网桥协议数据单元（BPDU），没有 SNAP 首部。Length 为 `0x0026`，即 `3 + 35 = 38` 字节。以太网为满足最小帧长添加的 8 字节填充不计入 Length，接收端据此确定 BPDU 在哪里结束。[IEEE 802.1 工作组的桥接协议封装表](https://www.ieee802.org/1/files/public/docs2004/ah-suzuki-addressing-issues-1104-01.pdf#page=13)

## Ethernet II 与 LLC/SNAP 的封装对比

把同一份 100 字节的 IPv4 数据报放进两种无标签以太网帧。两帧的目的 MAC、源 MAC 都相同，区别从偏移 `12` 开始。表中帧长包含 FCS。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html) · [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

| 比较项 | Ethernet II | IEEE 802.3 长度字段配合 LLC/SNAP |
| --- | --- | --- |
| 偏移 `12` 处的两个字节 | `08 00`（EtherType） | `00 6c`（Length） |
| 标识 IPv4 的 `08 00` | 以太网首部，偏移 `12` | SNAP 首部，偏移 `20` |
| IPv4 首部起点 | 偏移 `14` | 偏移 `22` |
| 此例的帧长 | `14 + 100 + 4 = 118` 字节 | `14 + 8 + 100 + 4 = 126` 字节 |
| MAC 客户数据上限为 1500 字节时的 IP MTU | 1500 字节 | `1500 - 8 = 1492` 字节 |

常见的以太网 IPv4 通信采用 Ethernet II，接收端读完 EtherType 就能把数据报交给 IPv4 处理。[RFC 1122 第 2.3.3 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-2.3.3)要求以太网主机支持收发 RFC 894 格式的 IP 数据报。若主机支持发送这两种封装，默认应选 RFC 894。表中的 1492 字节只适用于这里的以太网封装条件，不能据此推算无线局域网的 IP MTU。
