---
description: LLDP（链路层发现协议）让直连设备相互通告身份和端口信息。接收端根据 LLDPDU 中的机箱标识和端口标识核对布线，根据生存时间（TTL）更新或删除邻居表项。
---

# IEEE 802.1AB LLDP：链路层发现协议

交换机 S1 和 S2 之间有两条链路，两端都把它们聚合成了一个逻辑端口。S1 上的成员端口是 p3 和 p4，S2 上的是 p7 和 p8。核对布线时，怎样判断 S1 的 p3 接到了 S2 的哪个端口？

**链路层发现协议**（Link Layer Discovery Protocol，LLDP）让设备从各个端口通告自己的设备标识、端口标识和能力。接收端把这些信息和收到帧的本地端口记在一起，就能得到链路两端的对应关系。LLDP 由 [IEEE 802.1AB](https://standards.ieee.org/ieee/802.1AB/11787/) 定义，直接工作在 L2 数据链路层（Data Link Layer），端口没有 IP 地址也能收发通告。

## LLDPDU 的以太网封装

链路层发现协议数据单元（Link Layer Discovery Protocol Data Unit，LLDPDU）直接放在[以太网帧](03-ieee-802-3-ethernet.md#以太网帧的格式)的数据字段中。下图为常见的无标签封装，偏移从目的 MAC 的第一个字节算起，`B` 表示字节。

```text
0         6         12          14
+---------+---------+-----------+-------------------+-------+-----+
| Dst MAC | Src MAC | EtherType | LLDPDU            | Pad   | FCS |
| 6 B     | 6 B     | 88 cc     | variable          | 0+ B  | 4 B |
+---------+---------+-----------+-------------------+-------+-----+
```

- **目的 MAC** 通常为组地址 `01:80:c2:00:00:0e`。网桥不把发往这个地址的帧转发到其他端口，因此在交换网络中，通告通常只到达直连邻居。
- **源 MAC** 是发送方使用的单播 MAC 地址。即使同一台交换机的不同端口使用不同的源 MAC，它们也可以在 LLDPDU 中通告同一个设备标识。
- **EtherType** 为 `0x88cc`。紧随其后的是 LLDPDU 的第一项信息，中间没有 IP 首部。
- **Pad 和 FCS** 由以太网处理。LLDPDU 不足 46 字节时补齐到 46 字节。帧校验序列（FCS）覆盖从目的 MAC 到数据和填充的末尾，抓包时网卡可能已去掉 FCS。

### 目的 MAC 决定通告能传多远

运行在端口上、负责收发和维护邻居信息的协议实体称为 **LLDP 代理**（LLDP Agent）。同一端口可以运行多个代理，用不同的目的 MAC 选择发现范围。下表列出三个常用的保留组地址。[IEEE 组 MAC 地址分配表](https://standards.ieee.org/products-programs/regauth/grpmac/public/)

| 目的 MAC | 发现范围 | 转发边界 |
| --- | --- | --- |
| `01:80:c2:00:00:0e` | 最近网桥（Nearest Bridge） | 各类网桥都不转发。 |
| `01:80:c2:00:00:03` | 最近的非 TPMR 网桥（Nearest non-TPMR Bridge） | 可以穿过双端口 MAC 中继器（Two-Port MAC Relay，TPMR），到达最近的非 TPMR 网桥。 |
| `01:80:c2:00:00:00` | 最近客户网桥（Nearest Customer Bridge） | 可以穿过 TPMR 和运营商的 S-VLAN 网桥，到达客户网桥。 |

假设客户的两台网桥通过运营商的 S-VLAN 网桥相连。使用第一种地址时，客户网桥只能发现与自己直连的运营商边缘网桥。若中间的网桥都转发第三种地址的帧，客户网桥还可以发现另一端的客户网桥。**判断两个邻居之间是否只有一段物理链路，要先看发现范围。** 下文的布线示例都使用第一种地址。

## LLDPDU 与 TLV 的格式

普通通告由一串类型、长度、值（Type-Length-Value，TLV）组成。开头三项依次是机箱标识、端口标识和生存时间，各出现一次。后面可以跟零项或多项可选信息。下图的报文用 End of LLDPDU 标明结束。[IEEE 802.1 工作组的单帧格式图](https://www.ieee802.org/1/files/public/docs2025/new-bottorff-lldp-for-lsvr-0425-v02.pdf#page=9)

```text
+------------+---------+--------------+-----------------+---------+
| Chassis ID | Port ID | Time To Live | Optional TLVs   | End     |
| Type 1     | Type 2  | Type 3       | ...             | Type 0  |
+------------+---------+--------------+-----------------+---------+
```

### 怎样从两个字节中读出类型和长度

每项 TLV 的首部占 2 字节。把这两个字节按高字节在前的顺序读成一个 16 位无符号数 `H`，最高 7 位是 Type，低 9 位是 Length。下图把最低位记为第 0 位。

```text
 15           9 8               0
+--------------+------------------+-----------------------+
| Type         | Length           | Value                 |
| 7 bits       | 9 bits           | 0-511 B               |
+--------------+------------------+-----------------------+
```

- `Type = H >> 9`，取值为 0～127。
- `Length = H & 0x01ff`，**只计算 Value 的字节数**。一项 TLV 共占 `2 + Length` 字节，下一项紧接在后面，没有对齐填充。

例如 `02 07` 写成二进制是 `0000001 000000111`，即 Type 1、Length 7。这一项占 9 字节。若首部是 `03 00`，Type 仍是 1，Length 却是 256，因为第一个字节的最低位属于长度。在 [LACPDU](11-ieee-802-1ax-lacp.md#版本-1-的报文布局) 中，类型和长度各占一字节，普通信息 TLV 的长度还包括首部。两种协议的 TLV 要分别解码。

### 普通通告中的信息

下表的 Length 都以字节为单位。类型 4～7 各自最多出现一次，管理地址可以有多个，每个地址各用一项 TLV。[IEEE 802.1AB 基本管理 TLV 表及管理地址格式](https://www.ieee802.org/1/files/public/docs2024/60802-woods-proxy-considerations-1024-v02.pdf#page=7)

| Type | TLV | Length | Value 的内容 |
| --- | --- | --- | --- |
| 1 | Chassis ID | 2～256 | 1 字节子类型和 1～255 字节机箱标识，用来识别发送系统。 |
| 2 | Port ID | 2～256 | 1 字节子类型和 1～255 字节端口标识，在该系统内区分发送端口。 |
| 3 | Time To Live（TTL） | 2 | 以秒为单位的无符号整数，取值为 0～65535。正值指定邻居信息的保留时间，0 表示立即删除。 |
| 4 | Port Description | 0～255 | 端口描述，例如管理员填写的线路用途或接线说明。 |
| 5 | System Name | 0～255 | 管理员分配的系统名称，例如 `S2`。 |
| 6 | System Description | 0～255 | 系统描述，可包含硬件型号、操作系统和软件版本。 |
| 7 | System Capabilities | 4 | 两个 16 位位图，分别列出系统支持和当前启用的功能。 |
| 8 | Management Address | 9～167 | 管理地址、关联的接口编号和可选的对象标识符。 |
| 127 | Organizationally Specific | 4～511 | 组织标识、组织内的子类型和该组织定义的信息。 |
| 0 | End of LLDPDU | 0 | 首部为 `00 00`，没有 Value。读到这一项就停止解析。 |

类型 9～11 用于后文的[多帧传输](#一帧装不下所有-tlv-时)。接收端检查普通通告时，如果前三项中有任何一项缺失、位置错误或长度不合法，就丢弃这份通告。对于格式完整但不认识的可选项，可以按 Length 跳过。

**只有在 TLV 首部的位置读到 `00 00`，才表示结束。** MAC 地址和其他字段里也可能有连续的零字节。以太网帧需要填充时，显式的结束标记能把 LLDPDU 和填充区分开。

### 机箱标识和端口标识

Chassis ID 和 Port ID 的 Value 都以 1 字节的 Subtype 开头，后面的标识符按子类型解释。**同一个子类型编号在两项中的含义可以不同。** [IEEE 的 LLDP 类型定义](https://www.ieee802.org/1/files/public/MIBs/LLDP-V2-TC-MIB-200906080000Z.mib)

| Subtype | Chassis ID | Port ID |
| --- | --- | --- |
| 1 | 机箱组件别名（Chassis Component） | 接口别名（Interface Alias） |
| 2 | 接口别名（Interface Alias） | 端口组件别名（Port Component） |
| 3 | 端口组件别名（Port Component） | MAC 地址 |
| 4 | MAC 地址 | 网络地址 |
| 5 | 网络地址 | 接口名（Interface Name） |
| 6 | 接口名（Interface Name） | 代理电路标识（Agent Circuit ID） |
| 7 | 本地分配的标识（Locally Assigned） | 本地分配的标识（Locally Assigned） |

例如，`02 07 04 02 00 00 00 00 02` 中的 `04` 表示后面 6 字节是机箱 MAC 地址。若要用 MAC 地址标识端口，开头三个字节应改成 `04 07 03`。选择网络地址时，标识符还要以 1 字节的地址族编号开头，例如 `01 c0 00 02 02` 表示 IPv4 地址 `192.0.2.2`。

包含各自子类型的 Chassis ID 和 Port ID 合在一起，构成 **MAC 服务访问点标识符**（MAC Service Access Point Identifier，MSAP ID）。同一台交换机的 p7 和 p8 可以使用相同的 Chassis ID，靠不同的 Port ID 区分。采集拓扑时要保留两项的子类型和原始值，单独保存显示出来的名称会丢失信息。[RFC 7105 第 5.1 节](https://www.rfc-editor.org/rfc/rfc7105.html#section-5.1)给出了用 IP 地址标识机箱、用电路标识区分端口的例子。

### 系统支持和启用了哪些功能

System Capabilities TLV 的首部固定为 `0e 04`。后面的两个位图使用相同的位定义，最低位记为第 0 位。前一个位图列出系统支持的功能，后一个位图列出已启用的功能。后一个位图中置 1 的位，在前一个位图中也应置 1。

```text
+--------+---------------------+----------------------+
| 0e 04  | System Capabilities | Enabled Capabilities |
| 2 B    | 2 B                 | 2 B                  |
+--------+---------------------+----------------------+
```

| 位 | 功能 | 位 | 功能 |
| --- | --- | --- | --- |
| 0 | 其他功能 | 6 | DOCSIS 有线接入设备 |
| 1 | 中继器 | 7 | 仅作为终端站（Station Only） |
| 2 | MAC 网桥 | 8 | C-VLAN 组件 |
| 3 | 无线局域网接入点 | 9 | S-VLAN 组件 |
| 4 | 路由器 | 10 | 双端口 MAC 中继器 |
| 5 | 电话 | 11～15 | 保留 |

例如 `0e 04 00 14 00 04` 中，`0x0014 = 0x0004 + 0x0010`，说明系统支持桥接和路由，`0x0004` 则说明当前只启用了桥接。Station Only 表示只有终端站功能，应单独使用。[RFC 4957 第 3.4.3 节](https://www.rfc-editor.org/rfc/rfc4957.html#section-3.4.3)讨论了主机如何利用对端通告的网桥能力判断链路接入情况。

### 管理地址中的三处长度

Management Address TLV 告诉网络管理系统可以尝试通过哪个地址管理设备。下图中 `m` 是地址本身的字节数，`n` 是对象标识符的字节数。

```text
+-----------+----------+----------+---------+--------+--------+---------+-----+
| Type, Len | Addr Len | Addr Sub | Address | If Sub | If Num | OID Len | OID |
| 2 B       | 1 B      | 1 B      | m B     | 1 B    | 4 B    | 1 B     | n B |
+-----------+----------+----------+---------+--------+--------+---------+-----+
```

1. **Len** 统计整个 Value，共 `8 + m + n` 字节。
2. **Addr Len** 只统计地址子类型和地址，共 `1 + m` 字节。地址长 1～31 字节。`Addr Sub` 采用 [IANA 地址族编号](https://www.iana.org/assignments/address-family-numbers/address-family-numbers.xhtml)，1 表示 IPv4，2 表示 IPv6，6 表示 IEEE 802 地址族。
3. **OID Len** 只统计后面的对象标识符（Object Identifier，OID），取值为 0～128。OID 标明与管理地址关联的硬件组件或协议实体类型，采用 ASN.1 基本编码规则（BER）中对象标识符的值部分。没有 OID 时，长度字节仍在，值为 0。

地址和 OID 之间是接口编号。`If Sub` 为 1 时编号未知，`If Num` 填 0。`If Sub` 为 2 时使用 [RFC 2863](https://www.rfc-editor.org/rfc/rfc2863.html#section-6) 定义的接口索引 `ifIndex`，为 3 时使用设备自己的端口编号。这个编号对应**管理地址所在的接口**，可以与发送 LLDPDU 的端口不同。

### 组织自定义的 TLV

类型 127 为不同组织留出独立的编号空间。Value 的前 3 字节是组织唯一标识符（Organizationally Unique Identifier，OUI）或[公司标识符（Company ID，CID）](https://standards.ieee.org/products-programs/regauth/cid/)。接下来 1 字节是组织内的子类型，余下 0～507 字节由该组织定义。

```text
+------------------+---------+---------+--------------------------+
| Type 127, Length | OUI/CID | Subtype | Organization-specific    |
| 2 B              | 3 B     | 1 B     | 0-507 B                  |
+------------------+---------+---------+--------------------------+
```

以 [IEEE 802.1 分配的子类型](https://1.ieee802.org/assigned-numbers/)为例，下面两项可以帮助核对交换机端口配置。

- **Port VLAN ID** 的字节为 `fe 06 00 80 c2 01 00 64`。`fe 06` 表示类型 127、长度 6，`00 80 c2` 是 IEEE 802.1 的 OUI，`01` 选择端口 VLAN 标识符，最后两字节 `00 64` 表示 [PVID](09-ieee-802-1q-vlan.md#入站分类与-pvid) 为 100。这个值描述端口如何给无标签入站数据帧归类。它既不列出干道允许通过的全部 VLAN，也不会给这帧 LLDP 加上 VLAN 标签。[Port VLAN ID 格式图](https://www.ieee802.org/1/files/public/docs2023/yangsters-smansfield-lldp-802dot3-0523-v02.pdf#page=3)
- **Link Aggregation** 的字节为 `fe 09 00 80 c2 07 07 00 00 00 65`。同一个 OUI 后的第一个 `07` 是子类型，第二个 `07` 是聚合状态，最后 4 字节是聚合端口标识符（Aggregated Port ID）101。接收端可以据此把发送方的成员端口归到同一个聚合接口下。[IEEE 802.1AX 修订草案附录 F](https://www.ietf.org/lib/dt/documents/LIAISON/liaison-2014-11-08-ieee-8021-rtg-completion-of-8021ax-rev-link-aggregation-to-ietf-routing-area-and-routing-area-wg-attachment-2.pdf#page=324)

聚合状态字节按下表解释，最低位记为第 0 位。例中的 `0x07` 表示链路支持聚合、当前已聚合，通告由成员端口发出。

| 位 | 含义 |
| --- | --- |
| 0 | 1 表示链路具备聚合能力。 |
| 1 | 1 表示链路当前已加入聚合组。 |
| 3～2 | 从高位到低位读，`00` 表示未指明端口类型，`01` 表示成员端口，`10` 表示聚合器，`11` 表示只有一个成员端口的聚合器。 |
| 4～7 | 保留，发送时置 0，接收时忽略。 |

换一个组织，同样的子类型就有不同含义。例如 [RFC 8520 第 12 节](https://www.rfc-editor.org/rfc/rfc8520.html#section-12) 使用 IANA 的 OUI `00 00 5e` 和子类型 `01`，后面携带 1～255 字节的制造商使用描述（MUD）URL。IP 电话常用的媒体终端发现扩展（LLDP-MED）也通过组织自定义 TLV 通告语音网络策略、供电和位置等信息。[RFC 7460 第 7.5 节](https://www.rfc-editor.org/rfc/rfc7460.html#section-7.5)

## 用两端的 LLDP 通告核对布线

假设 S1 和 S2 在每个成员端口上都运行 LLDP 代理，各自用系统 MAC 地址作为 Chassis ID，用端口名作为 Port ID。S2 的 p7 和 p8 都属于聚合接口 101。下图是要核对的实际接线。

```text
        +------------+                     +------------+
        |         p3 +---------------------+ p7         |
A ------+ p1  S1     |                     |     S2  p1 +------ B
        |         p4 +---------------------+ p8         |
        +------------+                     +------------+
```

### S1 从 p3 收到的帧

下面构造一帧 S2 从 p7 发出的 LLDP 通告。左列是从以太网目的 MAC 开始的十进制字节偏移，中间是十六进制字节，省略 FCS。

```text
Offset  Hex                                        Field
     0  01 80 c2 00 00 0e                          Destination MAC
     6  02 00 00 00 02 07                          Source MAC
    12  88 cc                                      EtherType
    14  02 07 04 02 00 00 00 00 02                 Chassis ID
    23  04 03 05 70 37                             Port ID
    28  06 02 00 79                                Time To Live
    32  08 08 74 6f 20 53 31 20 70 34              Port Description
    42  0a 02 53 32                                System Name
    46  0e 04 00 14 00 04                          System Capabilities
    52  10 0c 05 01 c0 00 02 02 02 00 00 00 2a 00  Management Address
    66  fe 06 00 80 c2 01 00 64                    Port VLAN ID
    74  fe 09 00 80 c2 07 07 00 00 00 65           Link Aggregation
    85  00 00                                      End of LLDPDU
```

先看开头三项。偏移 `14` 的机箱标识是 `02:00:00:00:00:02`，与以太网源 MAC 不同。偏移 `23` 的 Port ID 使用子类型 5，`70 37` 按 ASCII 读作 `p7`。偏移 `28` 的 TTL 是 `0x0079`，即 121 秒。只读到这里，S1 就已经知道**本地 p3 收到了对端 p7 的通告**。

再看偏移 `32` 和 `42` 的两段文本。系统名是 `S2`，端口描述却写着 `to S1 p4`。这是 S2 上为 p7 填写的一条旧备注。**本地端口 p3 来自 S1 的收帧记录，发送方的 LLDPDU 里没有专门填写对端端口的字段。**

偏移 `52` 的管理地址可以按前面的三处长度拆开。

```text
10 0c   05   01   c0 00 02 02   02   00 00 00 2a   00
-----   --   --   -----------   --   -----------   --
T,Len   5    IPv4  192.0.2.2    idx       42       OID Len
```

`0c` 表示 Value 占 12 字节，`05` 表示地址子类型和 IPv4 地址合占 5 字节，最后的 `00` 表示没有 OID。管理接口的 `ifIndex` 是 42。下一项从 `52 + 2 + 12 = 66` 开始。两项组织自定义 TLV 分别给出 PVID 100 和聚合端口标识符 101。整份 LLDPDU 长 `85 + 2 - 14 = 73` 字节，无须填充，计入 FCS 后帧长 91 字节。

### 用反方向的通告核对接线

S1 的 p3 也从本端发出一份通告，其中 Chassis ID 是 S1 的系统 MAC，Port ID 是 `p3`。把两台交换机各自学到的邻居表放在一起，就可以从两个方向核对同一条链路。

| 记录所在设备 | 本地接收端口 | 对端 Chassis ID | 对端 System Name | 对端 Port ID |
| --- | --- | --- | --- | --- |
| S1 | p3 | `02:00:00:00:00:02` | S2 | p7 |
| S2 | p7 | `02:00:00:00:00:01` | S1 | p3 |
| S1 | p4 | `02:00:00:00:00:02` | S2 | p8 |
| S2 | p8 | `02:00:00:00:00:01` | S1 | p4 |

前两行相互印证，p3 接 p7。后两行表明 p4 接 p8。S2 的 p7 和 p8 都通告了聚合端口 101，但各自保留独立的 Port ID，所以仍能分辨两条线。若设备只在聚合接口上运行 LLDP，邻居表可能只显示逻辑接口，无法据此还原每条成员链路的接线。

## 邻居表如何更新和老化

### 两个方向独立通告

普通 LLDP 通告不要求对端应答或确认。每个代理可以配置为只发送（Tx Only）、只接收（Rx Only）、收发（Tx and Rx）或关闭（Disabled）。例如 S2 的 p7 只发送，S1 的 p3 只接收，那么上表第一行可以持续刷新，第二行却不会建立。只在一端查到邻居时，先核对两个方向的收发设置。[IEEE LLDP 代理管理状态](https://www.ieee802.org/1/files/public/MIBs/LLDP-V2-MIB-200906080000Z.mib)

启用发送的代理周期性地通告本地信息。本地信息变化时可以提前发送，发现新邻居时还可以短时间内连续发送几次，让对端尽快学到本端信息。[H3C 对 LLDP 快速发送机制的说明](https://www.h3c.com/cn/d_202507/2609320_30005_0.htm)

接收端在同一本地端口、同一发现范围内按 MSAP ID 区分邻居。收到同一邻居的新通告时，更新它的属性并重新计时。例如把 p7 的描述改成 `to S1 p3`，S1 会更新原记录中的描述，邻居数量保持不变。

### TTL 从最后一次收到通告算起

**发送方在 TTL 中给出保留秒数，接收方从收到有效通告时开始倒计时。** 发送周期本身没有单独的 TLV。以前面这帧为例，假设 S2 的发送间隔（`msgTxInterval`）为 30 秒，保持倍数（`msgTxHold`）为 4，按 [IEEE 802.1AB 的 TTL 计算说明](https://www.ieee802.org/1/files/public/docs2022/60802-Dorr-LLDP-0522-v02.pdf#page=4)得到以下结果。

```text
TTL = min(65535, msgTxInterval * msgTxHold + 1)
    = min(65535, 30 * 4 + 1) = 121 s
```

有些设备直接配置保持时间。例如 [Cisco 的 LLDP 默认配置](https://www.cisco.com/c/en/us/td/docs/switches/blades/3030/software/release/12-2_37_se/configuration_/guide/swlldp.html)使用 30 秒发送间隔和 120 秒保持时间。分析报文时应以实际收到的 TTL 为准。

假设物理链路一直连通，S1 在第 0、30、60 秒收到 S2 的通告，此后再也没有收到。只看 S1 的 p3 上这条记录，时间变化如下。

| 时刻 | p3 收到的通告 | 记录的变化 |
| --- | --- | --- |
| 第 0 秒 | TTL 121 | 新建记录，预计第 121 秒到期。 |
| 第 30 秒 | TTL 121 | 重新计时，预计第 151 秒到期。 |
| 第 60 秒 | TTL 121，端口描述已修正 | 更新描述，预计第 181 秒到期。 |
| 第 90 秒 | 未收到 | 还剩 91 秒，保留记录。 |
| 第 181 秒 | 仍未收到 | 自上次接收已满 121 秒，删除记录。 |

### TTL 为 0 时立即撤销

如果第 90 秒时管理员在 S2 的 p7 上关闭 LLDP，且链路仍能发送，p7 可以先发出一份关闭通告（Shutdown LLDPDU）。它保留原来的机箱标识和端口标识，把 TTL 置 0，省去其他可选信息。[关闭通告的格式和接收处理](https://info.support.huawei.com/info-finder/encyclopedia/en/detail?action=queryEntityDetail&keyword=LLDP)

```text
02 07 04 02 00 00 00 00 02   Chassis ID
04 03 05 70 37               Port ID
06 02 00 00                  Time To Live = 0
00 00                        End of LLDPDU
```

这份 LLDPDU 只有 `9 + 5 + 4 + 2 = 20` 字节，以太网还要补 26 字节。TTL 中的 `00 00` 是长度为 2 的 Value，紧跟其后的 `00 00` 才是结束标记。S1 收到后立即删除 p3 上对应 p7 的记录，p4 上对应 p8 的记录不受影响。

若 S2 突然掉电，就没有机会发送关闭通告。S1 可以通过本地链路断开事件获知故障。反过来，仅仅因为 LLDP 超时而删除记录，也不能推断物理链路已经断开。如果聚合组使用 LACP，[LACP 接收定时器](11-ieee-802-1ax-lacp.md#物理断链与协议超时)独立运行，成员能否继续转发由聚合状态决定。

## 一帧装不下所有 TLV 时

假设 S2 还要发布一组较长的设备信息，一帧放不下全部 TLV。[IEEE 802.1ABdh](https://1.ieee802.org/tsn/802-1abdh/) 定义了多帧传输机制。S2 把一部分完整的 TLV 放到扩展报文（Extension LLDPDU，XPDU）中，在普通通告里附上一份清单。S1 先比较清单和本地已有信息，再用单播请求缺少或已变化的部分。

```text
S1 p3                                                   S2 p7
  | <---- Normal: Chassis ID, Port ID, TTL, Manifest, ... -- |
  | ------ XREQ:  Chassis ID, Port ID, Extension Request --> |
  | <---- XPDU:   Chassis ID, Port ID, Extension ID, ... --- |
```

三类报文都使用 EtherType `0x88cc`，LLDPDU 的前两项都是 Chassis ID 和 Port ID。**看第三项的类型就能区分普通通告、扩展请求和扩展报文。** 下表中 `k` 是本项携带的扩展报文描述符个数。[多帧 LLDPDU 和 TLV 格式图](https://datatracker.ietf.org/meeting/112/materials/slides-112-lsvr-3-ieee-lldpv2-update-00#page=12)

| Type | TLV | Length（字节） | Value 的组成 |
| --- | --- | --- | --- |
| 9 | 清单（Manifest），位于普通通告的 TTL 之后 | `10 + 6k` | 6 字节返回 MAC，3 字节管理信息条目总大小，1 字节扩展报文数量，随后是各报文的描述符。 |
| 10 | 扩展请求（Extension Request），是请求报文的第三项 | `14 + 6k` | 6 字节返回 MAC，6 字节范围 MAC，1 字节保留，1 字节请求数量，随后是所请求的描述符。 |
| 11 | 扩展标识（Extension Identifier），是扩展报文的第三项 | 8 | 6 字节范围 MAC，1 字节扩展报文编号，1 字节修订号。后续 TLV 携带具体信息。 |

范围 MAC（Scope MAC Address）沿用原普通通告的目的 MAC，标明这些单播报文属于哪个发现范围。返回 MAC 指定下一步单播的目的地址。S1 把请求发往清单中给出的地址，S2 把扩展报文发往请求中给出的地址。

每个描述符包含 1 字节编号、1 字节修订号和 4 字节校验值。例如清单中有 3 份扩展报文，只有第 2 份发生变化，S1 就可以只请求第 2 份。这样，普通通告仍按周期发送，额外的单播交换只在接收端需要补充信息时发生。[IEEE 802.1 工作组的多帧交互示意图](https://www.ieee802.org/1/files/public/docs2025/new-bottorff-lldp-for-lsvr-0425-v02.pdf#page=13)

## 为什么能看到邻居，主机之间却不通

主机 A 和 B 分别接在 S1 和 S2 的 p1 端口上，两个端口都属于 VLAN 100。假设两台交换机上的四条 LLDP 邻居记录都在刷新，A 广播的 ARP 请求却到不了 B。沿着帧的路径看，LLDP 和用户帧经过的处理步骤不同。

- S2 的 p7、p8 分别发出 LLDP 通告，S1 在 p3、p4 本地接收。即使 S1 从未收到过 B 的数据帧，也能学到 S2 的两个端口。
- A 的请求要由 S1 在 VLAN 100 内泛洪，经过聚合接口的一条可用成员链路，再由 S2 从 p1 发给 B。若 S2 的聚合接口漏配了 VLAN 100，带标签的请求会被过滤，两条链路上的 LLDP 通告却仍能正常到达。

因此，邻居表可以用来核对接线。要确认 A 和 B 能否通信，还要检查[聚合成员的收发状态](11-ieee-802-1ax-lacp.md#端口何时开始收发用户帧)和[两端的 VLAN 转发规则](09-ieee-802-1q-vlan.md#交换机如何按-vlan-转发帧)。

LLDP 中的设备标识和管理地址由对端自行通告，普通通告本身不验证发送方身份。需要根据身份决定设备能否接入网络时，可以使用 [IEEE 802.1X](13-ieee-802-1x.md)。
