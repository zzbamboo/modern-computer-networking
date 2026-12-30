# QinQ：双层 VLAN 标签技术

两家客户都用 VLAN 100 连接各自的两个站点。帧经过同一条运营商链路时，单看 VLAN 100 就无法区分它们。QinQ（802.1Q-in-802.1Q）在客户的 [VLAN 标签](07-vlan.md)外再加一个服务 VLAN 标签，让两家客户可以保留各自的 VLAN 编号。IEEE 802.1ad 定义了这种运营商桥接（Provider Bridging）机制，后来并入 IEEE 802.1Q。[IEEE 802.1ad](https://www.ieee802.org/1/pages/802.1ad.html) · [IEEE 802.1Q-2022](https://1.ieee802.org/maintenance/p802-1q-rev/)

## 双层 VLAN 帧格式

从源 MAC 往后读，先是运营商添加的服务 VLAN 标签（Service VLAN Tag，S-Tag），再是原有的客户 VLAN 标签（Customer VLAN Tag，C-Tag）。下图上方标出从目的 MAC 开始计算的字节偏移，`N` 是数据与填充的总字节数。[RFC 7133 第 6 节图 2](https://www.rfc-editor.org/rfc/rfc7133.html#section-6)

```text
0         6         12      16      20            22               22+N
+---------+---------+-------+-------+-------------+----------------+-----+
| Dst MAC | Src MAC | S-Tag | C-Tag | Length/Type | Data + Padding | FCS |
| 6 B     | 6 B     | 4 B   | 4 B   | 2 B         | N B            | 4 B |
+---------+---------+-------+-------+-------------+----------------+-----+
```

帧中只有一对 MAC 地址。`Dst MAC` 和 `Src MAC` 仍是客户帧的目的地址和源地址。原来的 [Length/Type](01-ieee-802-3-ethernet.md#length-type-与-ethernet-ii) 移到偏移 `20`，表示数据长度（不含填充）或后续协议的 EtherType。数据从偏移 `22` 开始，短帧在数据之后添加必要的填充。

帧校验序列（FCS）覆盖从目的 MAC 到数据与填充末尾的所有字节，包括两层标签。插入、移除或改写标签后，发送端按出站帧重新计算 FCS。

### S-Tag 与 C-Tag 的字段

每个标签由 2 字节的标签协议标识符（Tag Protocol Identifier，TPID）和 2 字节的标签控制信息（Tag Control Information，TCI）组成，均按高字节在前的顺序读取。下图每行 16 位，最低位是第 0 位。[RFC 7133 附录 A 图 A-4](https://www.rfc-editor.org/rfc/rfc7133.html#appendix-A) · [IEEE 802 编号表](https://www.iana.org/assignments/ieee-802-numbers/ieee-802-numbers.xhtml)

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

| 字段 | 长度 | 含义与取值 |
| --- | --- | --- |
| `TPID` | 16 位 | 标识当前标签的类型。IEEE 802.1Q 为 S-Tag 分配 `0x88a8`，为 C-Tag 分配 `0x8100`。 |
| `PCP` | 3 位 | 优先级码点（Priority Code Point），取值 `0`–`7`。运营商可按外层 PCP 选择流量类别，客户可按内层 PCP 调度流量。 |
| `DEI` | 1 位 | 丢弃资格指示位（Drop Eligible Indicator）。发生拥塞时，启用 DEI 的交换机可优先丢弃该位为 `1` 的帧。 |
| `S-VID` | 12 位 | 外层 TCI 的低 12 位，标识运营商网络中的服务 VLAN（S-VLAN）。 |
| `C-VID` | 12 位 | 内层 TCI 的低 12 位，标识客户网络中的客户 VLAN（C-VLAN）。 |

两层 VID 各自用 `1`–`4094` 标识 VLAN。`0` 表示该层标签未指定 VLAN，`4095`（`0xfff`）保留。旧格式图中 C-Tag 的第 12 位标为 CFI，现行格式的两层标签都在这一位放 DEI。[VLAN 标签的字段](07-vlan.md#标签的字段) · [RFC 7780 第 7 节](https://www.rfc-editor.org/rfc/rfc7780.html#section-7)

### 从报文字节读出两层标签

沿用[以太网一节](01-ieee-802-3-ethernet.md#带-vlan-标签时如何找到内层协议)的 IPv4 帧。从偏移 `12` 开始，依次读出五个 16 位整数。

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

## 运营商如何选择 S-VLAN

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

## 一份 ARP 请求如何穿过运营商网络

沿用上图的基本 QinQ 配置和[上一节](07-vlan.md#一份-arp-请求经过两台交换机)的主机地址。A（`192.0.2.10/24`）要查询 B（`192.0.2.20/24`）的 MAC 地址，发出 [ARP 请求](04-arp.md#请求与应答)。下表列出从源 MAC 之后到 ARP 报文之前的全部字节。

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

假设各交换机都采用[独立 VLAN 学习](07-vlan.md#mac-地址学习与出站标记)（IVL）。请求经过时，CE 在 C-VLAN 100 中学习 A 的源 MAC，PE 和 P 在 S-VLAN 200 中学习同一个地址。B 应答时，帧的目的 MAC 就是 A 的地址，各台交换机可以直接用刚学到的条目转发。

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
3. B 再向 A 发送单播帧时，CE2 仍把帧发给 PE2。PE2 从 p1 收到帧，查到的出站端口也是 p1，于是停止转发，A 就收不到这帧。[以太网的转发过程](01-ieee-802-3-ethernet.md#交换机如何转发帧) · [Cisco 对 QinQ 地址学习的说明](https://www.cisco.com/c/en/us/td/docs/dcn/nx-os/nexus9000/104x/configuration/interfaces/cisco-nexus-9000-series-nx-os-interfaces-configuration-guide-release-104x/m_configuring_q-in-q_vlan_tunnels_9x.pdf#page=8)

两层标签共有 `4094 × 4094` 种可用的 VID 组合，但这里的运营商交换机只按外层 VID 划分学习和泛洪范围。采用前面的选择性 QinQ，把 C-VLAN 101 单独映射到 S-VLAN 201，PE2 就可以在 S-VLAN 200 和 201 中分别学习这个 MAC 地址。

## 链路上的标签与帧长

### 如何判断标签层数

`0x88a8` 只标识当前的 S-Tag。读完它的 TCI，还要检查接下来的两个字节，才能知道帧里有没有 C-Tag。假设 PE1 允许 p1 接收无标签帧，并且只添加 S-Tag。对于直接承载 IPv4 的帧，P 可能看到以下两种格式。[RFC 7133 附录 A 图 A-3 和图 A-4](https://www.rfc-editor.org/rfc/rfc7133.html#appendix-A)

| PE1 收到的帧 | P 收到的帧（从偏移 `12` 开始） | IPv4 首部的起始偏移 |
| --- | --- | --- |
| 无标签 | `88 a8 00 c8 08 00` | `18` |
| 带 C-VLAN 100 标签 | `88 a8 00 c8 81 00 00 64 08 00` | `22` |

有些设备还支持内外两层 TPID 都用 `0x8100`。例如，`81 00 00 c8 81 00 00 64 08 00` 同样带有两层标签。此时要结合标签的位置和端口配置判断哪一层由运营商处理。链路两端需要对外层 TPID 的取值达成一致，否则接收端可能无法识别预期的 S-VLAN。[Junos 的 QinQ 标签处理](https://www.juniper.net/documentation/us/en/software/junos/multicast-l2/topics/topic-map/q-in-q.html)

### 帧长与 IP MTU

以 Ethernet II 直接承载 1500 字节的 IP 数据报为例。沿用 A 到 B 的路径，从目的 MAC 算到 FCS，各段链路需要支持的帧长如下。

| 链路 | 标签 | 帧长（含 FCS） |
| --- | --- | --- |
| A → CE1、CE2 → B | 无 | `14 + 1500 + 4 = 1518` 字节 |
| CE1 → PE1、PE2 → CE2 | C-Tag | `18 + 1500 + 4 = 1522` 字节 |
| PE1 → P、P → PE2 | S-Tag 和 C-Tag | `22 + 1500 + 4 = 1526` 字节 |

只要各段链路都能承载表中的帧，IP MTU 就可以保持 1500 字节。如果 PE1 到 P 之间最多只允许 1522 字节（含 FCS），双标签帧最多能装下 `1522 - 22 - 4 = 1496` 字节的 IP 数据报。普通二层交换机不会对其中的 IP 数据报分片，因此短小的 ARP 请求和应答可以正常通过，承载 1500 字节数据报的帧却会因超长被丢弃。[QinQ 的 MTU 要求](https://www.juniper.net/documentation/us/en/software/junos/multicast-l2/topics/topic-map/q-in-q.html)

核对设备的帧长限制时，要确认它是否计入 FCS。同一帧在链路上长 1526 字节，如果抓包保留了两层标签但省略了 FCS，记录的长度就是 1522 字节。[Wireshark 对以太网 FCS 的说明](https://wiki.wireshark.org/Ethernet)
