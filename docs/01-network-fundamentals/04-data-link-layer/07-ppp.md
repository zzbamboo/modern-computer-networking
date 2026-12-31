---
description: PPP（点对点协议）用协议字段区分同一条链路上的控制报文和网络层数据报。两端用 LCP 协商链路参数，按需完成 PAP 或 CHAP 认证，再分别用 IPCP 和 IPv6CP 启用 IPv4 和 IPv6。
---

# PPP：点对点协议

PPP（Point-to-Point Protocol，点对点协议）在 L2 数据链路层（Data Link Layer）连接两个端点。路由选定一条 PPP 链路后，帧的接收方就确定了，发送端无需用 [ARP](06-arp.md) 查询下一跳的 MAC 地址。接收端仍需区分链路控制报文、IPv4 数据报和 IPv6 数据报，PPP 用 `Protocol` 字段标明载荷的协议。[RFC 1661 第 1 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-1)

## PPP 封装格式

下图从 `Protocol` 的第一个字节画起。底层的成帧方式负责标出这段数据的起止位置，PPP 通用封装中没有总长度字段。[RFC 1661 第 2 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-2)

```text
+----------+-------------+-------------+
| Protocol | Information | Padding     |
| 1 or 2 B | 0 or more B | 0 or more B |
+----------+-------------+-------------+
           |<--------- <= MRU -------->|
```

| 字段 | 含义与取值 |
| --- | --- |
| `Protocol`（协议） | 默认 2 字节，高字节在前。高字节的最低位为 `0`，低字节的最低位为 `1`。协商允许压缩后，可省略值为 `0x00` 的高字节。接收端读到首字节的最低位为 `1`，就知道协议号到此结束。 |
| `Information`（信息） | 携带 `Protocol` 指定的报文。例如协议号为 `0x0021` 时，信息字段从 IPv4 首部开始，包含一个完整的 IPv4 数据报。 |
| `Padding`（填充） | 发送端可在报文末尾添加填充。接收端按所承载协议的规则识别报文终点，例如通过 IPv4 首部的总长度排除填充。 |

最大接收单元（Maximum Receive Unit，MRU）限制 **`Information` 与 `Padding` 的总字节数**，默认值为 1500。`Protocol` 单独计数。例如，一个 1500 字节的 IPv4 数据报带上 2 字节协议号后占 1502 字节，仍符合默认 MRU。[RFC 1661 第 6.1 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6.1)

同一条链路上，配置某种网络层协议和传送该协议的数据报使用不同的协议号。下表列出常用值。[IANA 的 PPP 协议号表](https://www.iana.org/assignments/ppp-numbers/ppp-numbers.xhtml)

| `Protocol` | `Information` 中的报文 | 用途 |
| --- | --- | --- |
| `0xc021` | LCP（Link Control Protocol，链路控制协议） | 建立、配置、检测和终止链路。 |
| `0xc023` | PAP（Password Authentication Protocol，口令认证协议） | 用身份和口令认证对端。 |
| `0xc223` | CHAP（Challenge Handshake Authentication Protocol，挑战握手认证协议） | 用挑战和响应认证对端。 |
| `0x8021` | IPCP（IP Control Protocol） | 配置 IPv4 参数。 |
| `0x0021` | IPv4 数据报 | 传送 IPv4 数据。 |
| `0x8057` | IPv6CP（IPv6 Control Protocol） | 配置 IPv6 参数。 |
| `0x0057` | IPv6 数据报 | 传送 IPv6 数据。 |

## 串行链路上的类 HDLC 帧

在串行链路上，PPP 可以采用类似 HDLC（High-Level Data Link Control，高级数据链路控制）的帧格式。下图给出未经压缩和转义的布局。中间的 `PPP` 包括上图的三个字段。[RFC 1662 第 3.1 节](https://www.rfc-editor.org/rfc/rfc1662.html#section-3.1)

```text
+------+---------+---------+-------------------+----------+------+
| Flag | Address | Control | PPP               | FCS      | Flag |
| 7e   | ff      | 03      | Protocol, ...     | 2 or 4 B | 7e   |
+------+---------+---------+-------------------+----------+------+
       |<------------ covered by FCS --------->|
```

- **标志（`Flag`）** 占 1 字节，值为 `0x7e`（`01111110`）。相邻两帧可以共用一个标志。连续两个标志之间的空帧会被丢弃。
- **地址（`Address`）** 占 1 字节，默认值 `0xff` 表示全站地址。点对点链路无需给两端分配不同的站地址。
- **控制（`Control`）** 占 1 字节，默认值 `0x03` 表示无编号信息帧（UI），轮询/终止位（P/F）为 `0`。这个字段不携带帧序号。
- **帧校验序列（`FCS`）** 默认 2 字节，也可协商为 4 字节，低字节先发。发送端对实际发送的地址、控制、协议、信息和填充字段计算 CRC，首尾标志和随后为透明传输插入的内容都不参与计算。接收端丢弃校验失败的帧。

### 帧内的标志如何处理

如果信息字段里也出现 `0x7e`，接收端如何判断它是不是帧尾？RFC 1662 按链路传输的单位规定了两种处理方式。

- **字节填充。** 异步链路和字节同步链路使用 `0x7d` 作为转义字节。发送端先追加 FCS，再扫描两个标志之间的所有字节。需要转义时，先发 `0x7d`，再发原字节与 `0x20` 异或的结果。因此 `7e` 变成 `7d 5e`，`7d` 变成 `7d 5d`。异步链路默认还会转义 `0x00` 到 `0x1f` 的控制字符。接收端按接收映射表滤掉未转义的指定控制字符，还原转义序列后再校验 FCS。[RFC 1662 第 4.2 节](https://www.rfc-editor.org/rfc/rfc1662.html#section-4.2) · [第 7.1 节](https://www.rfc-editor.org/rfc/rfc1662.html#section-7.1)
- **比特填充。** 比特同步链路在两个标志之间每遇到连续 5 个 `1` 就插入一个 `0`，包括落在 FCS 中的连续 `1`。这样帧内就不会出现标志中的连续 6 个 `1`。接收端去掉插入的 `0` 后再校验 FCS。[RFC 1662 第 5.2 节](https://www.rfc-editor.org/rfc/rfc1662.html#section-5.2)

[PPPoE](08-pppoe.md) 使用以太网承载 PPP。进入会话阶段后，PPPoE 首部之后直接从 PPP 的 `Protocol` 开始，帧边界和帧校验由以太网提供。[RFC 2516 第 6 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-6) · [第 7 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-7)

## LCP 如何建立链路

底层链路就绪后，两端先用 LCP 协商链路参数。如果协商时要求认证，双方要等认证成功后才能进入网络层协议阶段。此时，每种网络层协议由各自的网络控制协议（Network Control Protocol，NCP）配置。下图给出一次正常建立和关闭链路的过程。[RFC 1661 第 3 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3)

```text
Dead -> Establish -> Authenticate -> Network -> Terminate -> Dead
           LCP        (optional)     NCPs, IP      LCP
```

### LCP 报文和配置选项

当 `Protocol` 为 `0xc021` 时，`Information` 中放一份 LCP 报文。LCP 首部固定为 4 字节。配置报文的 `Data` 中可依次放置零个或多个选项，下图的 `Option` 展示单个选项的格式。[RFC 1661 第 5 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-5) · [第 6 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6)

```text
       +------------+------------------+--------------+----------+
LCP    | Code (1 B) | Identifier (1 B) | Length (2 B) | Data ... |
       +------------+------------------+--------------+----------+

       +------------+--------------+----------+
Option | Type (1 B) | Length (1 B) | Data ... |
       +------------+--------------+----------+
```

| 字段 | 含义 |
| --- | --- |
| `Code` | 表示报文类型，决定如何解释后面的 `Data`。 |
| `Identifier` | 用于匹配请求与应答。配置应答沿用请求的标识符。修改选项后重新请求要换标识符，超时重发原请求可以沿用原值。 |
| 报文的 `Length` | 按大端序编码，从 `Code` 到 `Data` 末尾的总字节数，最小为 4。PPP 协议号和末尾填充都不计入。 |
| 报文的 `Data` | 长度为报文的 `Length - 4`。配置报文在这里放选项列表，其他类型按各自的格式填写。 |
| 选项的 `Type` | 标识要协商的参数。LCP、IPCP 和 IPv6CP 各自定义选项编号。 |
| 选项的 `Length` | 从本选项的 `Type` 起算，包含 `Type` 和 `Length` 自身。接收端按这个长度定位下一个选项。 |
| 选项的 `Data` | 长度为选项的 `Length - 2`。有些选项仅以是否出现表示开关，此时选项的 `Length` 为 2，`Data` 为空。 |

LCP 配置报文使用以下四种 `Code`。对一份有效的配置请求，接收端根据选项是否可接受选择一种应答。[RFC 1661 第 5.1–5.4 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-5.1)

| `Code` | 报文 | 选项如何填写 |
| --- | --- | --- |
| `1` | Configure-Request | 列出本端希望协商的选项。未列出的 LCP 选项采用默认值。 |
| `2` | Configure-Ack | 全部接受。逐字节回送请求中的选项，保持原值和原顺序。 |
| `3` | Configure-Nak | 选项可以协商，但取值需要调整。应答给出建议值，请求方可据此修改后重新请求。 |
| `4` | Configure-Reject | 选项无法识别或不愿协商。按原顺序原样返回被拒绝的选项，请求方在下一份请求中必须移除这些选项。 |

### 链路参数与协商方向

两端各发自己的 Configure-Request。许多选项描述的是**请求方希望怎样接收数据**，所以两个方向的参数可以不同。下表的长度包括选项头部的 2 字节。[RFC 1661 第 6 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6) · [RFC 1662 第 7.1 节](https://www.rfc-editor.org/rfc/rfc1662.html#section-7.1)

| `Type` | 选项 | 长度（字节） | 取值与作用 |
| --- | --- | --- | --- |
| `1` | MRU | 4 | 2 字节的最大接收单元。请求方告知对端发往自己时应遵守的长度上限。 |
| `2` | ACCM（异步控制字符映射表） | 6 | 4 字节位图。第 `n` 位为 `1` 时，对端发送字节值 `n` 要转义。最低位对应 `0x00`，异步链路默认值为 `0xffffffff`。 |
| `3` | Authentication-Protocol | 至少 4 | 前 2 字节指定对端须使用的认证协议，后接该协议要求的参数。默认不要求认证。 |
| `4` | Quality-Protocol | 至少 4 | 前 2 字节指定链路质量监测协议，后接协议参数。请求方希望收到对端的质量报告，默认关闭监测。 |
| `5` | Magic-Number | 6 | 4 字节的本端魔术字。若收到的 Configure-Request 中有和本端相同的魔术字，可能是链路发生了环回。 |
| `7` | PFC（协议字段压缩） | 2 | 无附加数据，表示本端能接收压缩的协议号。例如对端可将 IPv4 的 `00 21` 写成 `21`。 |
| `8` | ACFC（地址和控制字段压缩） | 2 | 无附加数据，表示本端能接收省略了 `ff 03` 的类 HDLC 帧。 |

例如，A 请求启用 PFC 和 ACFC，B 确认后，B 发往 A 的 IPv4 帧就可以把起始标志后的 `ff 03 00 21 45 ...` 缩短为 `21 45 ...`。其中 `45` 是 IPv4 首部的首字节。发送端按压缩后的字段计算 FCS。类 HDLC 帧承载 LCP 时始终保留完整的地址、控制和协议字段。[RFC 1661 第 6.5 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6.5) · [第 6.6 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6.6)

### 从一帧请求看双向协商

假设终端 A 和路由器 B 通过异步串行链路相连，双方都不启用压缩。A 请求把自己的 MRU 设为 1400 字节。下面是 A 发出的第一份 Configure-Request，使用默认的控制字符映射表和 16 位 FCS。第一行是转义前的帧内容，按字段分组。第二行是转义并加上首尾标志后的发送字节序列。[RFC 1662 附录 C.2](https://www.rfc-editor.org/rfc/rfc1662.html#appendix-C.2)

```text
   ff 03  c0 21  01 7e 00 08  01 04 05 78  c7 2a
7e ff 7d 23 c0 21 7d 21 7d 5e 7d 20 7d 28 7d 21 7d 24 7d 25 78 c7 2a 7e
```

B 在两个 `7e` 之间读到 `7d 5e`，把它还原为数据字节 `7e`。校验末尾的 `c7 2a` 后，B 就能逐段解释这份请求。

| 字节 | 解释 |
| --- | --- |
| `ff 03` | 类 HDLC 帧的地址和控制字段。 |
| `c0 21` | PPP 协议号，后面是 LCP 报文。 |
| `01 7e 00 08` | `Code=1` 表示配置请求，`Identifier=0x7e`，LCP 报文总长为 8 字节。 |
| `01 04 05 78` | `Type=1` 表示 MRU，选项占 4 字节。其值 `0x0578` 等于十进制的 1400。 |

假设 B 使用默认 MRU，并要求 A 通过 CHAP 认证。两端都接受对方的请求。下图仅列出 LCP 报文，字节均以十六进制表示。

```text
                          Code ID Length Options
A -> B  Configure-Request   01 7e 00 08   01 04 05 78
B -> A  Configure-Request   01 32 00 09   03 05 c2 23 05
B -> A  Configure-Ack       02 7e 00 08   01 04 05 78
A -> B  Configure-Ack       02 32 00 09   03 05 c2 23 05
```

按标识符配对，`7e` 这一组确定了 A 的 MRU 为 1400 字节。`32` 这一组要求 A 向 B 证明身份。B 的请求里没有 MRU 选项，沿用默认值 1500。**本端发出了 Configure-Ack，也收到了对自己请求的有效 Configure-Ack，LCP 才进入 `Opened` 状态。**[RFC 1661 第 3.4 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3.4) · [第 6.2 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6.2)

从发送端看，接口的 IP MTU（Maximum Transmission Unit，最大传输单元）限制从该接口发出的 IP 数据报长度。直接封装 IP 且没有其他限制时，A 可以按 B 的 MRU 把发送 MTU 设为 1500，B 则按 A 的 MRU 设为 1400。即使请求了较小的 MRU，RFC 1661 仍要求接收端保留接收 1500 字节信息字段的能力，以应对链路失去同步的情况。[RFC 1661 第 6.1 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-6.1) · [RFC 1332 第 2.1 节](https://www.rfc-editor.org/rfc/rfc1332.html#section-2.1)

## PAP 与 CHAP 认证

B 请求中的 `03 05 c2 23 05` 依次表示认证协议选项（`03`）、选项总长（`05`）、CHAP 协议号（`c2 23`）和算法编号（`05`，MD5）。如果 B 选择 PAP，选项为 `03 04 c0 23`，没有算法字段。若双方都要求认证，两端各自在自己的 LCP 请求中提出要求。[RFC 1334 第 2.1 节](https://www.rfc-editor.org/rfc/rfc1334.html#section-2.1) · [RFC 1994 第 3 节](https://www.rfc-editor.org/rfc/rfc1994.html#section-3)

PAP 和 CHAP 也使用 `Code`、`Identifier`、`Length` 组成的 4 字节首部。接收端先看 PPP 协议号，再解释 `Code`。例如 `Code=1` 在 PAP 中表示认证请求，在 CHAP 中表示挑战。下表按 B 认证 A 的方向列出两种协议的报文，括号中是 `Code`。[RFC 1334 第 2.2 节](https://www.rfc-editor.org/rfc/rfc1334.html#section-2.2) · [RFC 1994 第 4 节](https://www.rfc-editor.org/rfc/rfc1994.html#section-4)

| 协议与方向 | 报文 | 4 字节首部之后的内容 |
| --- | --- | --- |
| PAP，A → B | Authenticate-Request（1） | 1 字节身份长度、身份（`Peer-ID`）、1 字节口令长度、口令（`Password`）。两个长度分别只计算紧随其后的字段。 |
| PAP，B → A | Authenticate-Ack（2）或 Authenticate-Nak（3） | 1 字节消息长度和相应长度的消息（`Message`）。沿用请求标识符，表示接受或拒绝。 |
| CHAP，B → A | Challenge（1） | 1 字节 `Value-Size`、相应长度的挑战值（`Value`）、B 的名称（`Name`）。每次挑战都更换挑战值。 |
| CHAP，A → B | Response（2） | 同样依次为 `Value-Size`、`Value` 和 `Name`。沿用挑战标识符，值为响应摘要，名称标识 A。名称占报文剩余部分。 |
| CHAP，B → A | Success（3）或 Failure（4） | 沿用响应标识符，剩余部分为可选的结果消息，其长度由报文总长减去 4 得出。 |

在上例的 CHAP 认证中，A 把 1 字节挑战标识符、双方的共享秘密和挑战值依次拼接，计算出 16 字节的 MD5 摘要。B 独立计算并比较结果。PAP 在链路上明文传送口令，CHAP 传送响应摘要。两种认证都不加密后续 IP 数据报。若认证失败，认证方应终止链路。[RFC 1994 第 4.1 节](https://www.rfc-editor.org/rfc/rfc1994.html#section-4.1) · [RFC 1334 第 2 节](https://www.rfc-editor.org/rfc/rfc1334.html#section-2) · [RFC 1661 第 3.5 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3.5)

## IPCP 与 IPv6CP 如何启用 IP

认证成功或无需认证时，PPP 进入网络层协议阶段。IPCP 和 IPv6CP 分别协商 IPv4 和 IPv6，沿用 LCP 的 4 字节首部、配置选项格式和 `Code` 为 `1` 到 `7` 的报文。**只有对应的 NCP 进入 `Opened` 状态，才能收发该协议的数据报。** 例如 IPCP 已打开而 IPv6CP 仍在协商时，链路可以传送 IPv4，收到的 IPv6 数据报会被静默丢弃。[RFC 1661 第 3.6 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3.6) · [RFC 1332 第 2 节](https://www.rfc-editor.org/rfc/rfc1332.html#section-2) · [RFC 5072 第 3 节](https://www.rfc-editor.org/rfc/rfc5072.html#section-3)

### IPCP 协商 IPv4 地址

IPCP 的 IP-Address 选项占 6 字节，依次为 `Type=3`、`Length=6` 和 4 字节 IPv4 地址。Configure-Request 中的地址属于**发出请求的一端**。填 `0.0.0.0` 表示请对端建议一个地址。[RFC 1332 第 3.3 节](https://www.rfc-editor.org/rfc/rfc1332.html#section-3.3)

假设 B 已经配置了 `192.0.2.1`，A 希望从 B 获得一个地址。下图从 PPP 协议号开始列出每份报文。每个 IPCP 报文长 `0x000a` 字节，即 4 字节首部加 6 字节地址选项。

```text
                          Proto  Code ID Length  IP-Address
A -> B  Configure-Request 80 21   01  11 00 0a   03 06 00 00 00 00
B -> A  Configure-Request 80 21   01  31 00 0a   03 06 c0 00 02 01
B -> A  Configure-Nak     80 21   03  11 00 0a   03 06 c0 00 02 0a
A -> B  Configure-Ack     80 21   02  31 00 0a   03 06 c0 00 02 01
A -> B  Configure-Request 80 21   01  12 00 0a   03 06 c0 00 02 0a
B -> A  Configure-Ack     80 21   02  12 00 0a   03 06 c0 00 02 0a
```

B 用 Configure-Nak 建议 A 使用 `192.0.2.10`（`c0 00 02 0a`）。A 采纳建议，把标识符从 `11` 改成 `12` 后重新请求，B 才能原样确认这个地址。穿插其中的两份标识符为 `31` 的报文完成了 B 自己的地址协商，A 直接确认了 B 提出的 `192.0.2.1`。

此后，A 向 `198.51.100.20` 发送一个总长 1500 字节的 IPv4 数据报，路由选定这条 PPP 链路。PPP 封装的开头变为 `00 21 45 00 05 dc ...`。`00 21` 指示接收端把后面的内容交给 IPv4，`45` 是 IPv4 首部的第一个字节，`05 dc` 表示 IPv4 总长度为 1500。B 是这一跳的接收方，数据报的目的 IPv4 地址仍为 `198.51.100.20`。[RFC 1332 第 2.1 节](https://www.rfc-editor.org/rfc/rfc1332.html#section-2.1) · [IPv4](../05-network-layer/03-ipv4.md)

### IPv6CP 协商接口标识符

IPv6CP 的每份 Configure-Request 都要包含一个 Interface-Identifier 选项。它占 10 字节，依次为 `Type=1`、`Length=10` 和 8 字节接口标识符。两端协商的标识符须在这条链路上互不相同。下面是一份只携带该选项的请求，IPv6CP 报文长度为 `0x000e`（14 字节）。[RFC 5072 第 4.1 节](https://www.rfc-editor.org/rfc/rfc5072.html#section-4.1)

```text
Proto  Code ID Length  Type Len Interface-Identifier
80 57   01  41 00 0e    01  0a  34 21 56 78 9a bc de f0
```

若 A 的标识符协商为 `3421:5678:9abc:def0`，A 就能构造链路本地地址 `fe80::3421:5678:9abc:def0`。这个选项不包含全局单播地址的网络前缀。IPv6CP 打开后，IPv6 数据报使用协议号 `0x0057`。承载 IPv6 的 PPP 链路必须允许信息字段至少容纳 1280 字节。[RFC 5072 第 5 节](https://www.rfc-editor.org/rfc/rfc5072.html#section-5) · [第 2 节](https://www.rfc-editor.org/rfc/rfc5072.html#section-2) · [RFC 8200 第 5 节](https://www.rfc-editor.org/rfc/rfc8200.html#section-5)

## 链路检测与关闭

LCP 还定义了以下报文。表中的内容从 4 字节 LCP 首部之后算起。[RFC 1661 第 5.5–5.9 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-5.5)

| `Code` | 报文 | 用途与 `Data` 内容 |
| --- | --- | --- |
| `5`、`6` | Terminate-Request、Terminate-Ack | 请求关闭和确认关闭。应答沿用请求标识符，两者都可携带由发送端自行解释的数据。 |
| `7` | Code-Reject | 收到无法识别的 LCP 操作码时，回送从 `Code` 开始的原 LCP 报文。 |
| `8` | Protocol-Reject | LCP 打开后收到不支持的 PPP 协议时，回送 2 字节原协议号和原信息字段。两种拒绝报文都按对端 MRU 截短所附的原报文。 |
| `9`、`10` | Echo-Request、Echo-Reply | 在 LCP 打开时检测链路。应答沿用请求标识符。两者的 `Data` 都以发送方的 4 字节 Magic-Number 开头，未协商时填零，后面可带附加数据。 |
| `11` | Discard-Request | 用于测试，携带 4 字节 Magic-Number 和可选数据，接收端静默丢弃，无需应答。 |

关闭的范围取决于 PPP 协议号。例如 `80 21 05 ...` 是 IPCP 的终止请求，关闭 IPv4 后，已打开的 IPv6 仍可继续传输。`c0 21 05 ...` 则是 LCP 的终止请求，整条 PPP 链路进入终止阶段，所有网络层协议都随之停止传输。[RFC 1661 第 3.7 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3.7)

::: info 术语注释
- **LCP（链路控制协议）** 负责建立、检测和关闭 PPP 链路。建立链路时，双方用它协商链路参数，包括是否需要认证、采用哪种认证协议。
- **PAP（口令认证协议）** 由需要证明身份的一方发送用户名和明文口令，对方核对后决定是否接受。
- **CHAP（挑战握手认证协议）** 由认证方先发出一个挑战值，对方用双方预先共享的秘密计算并返回响应。认证方核对响应即可验证身份，共享秘密本身无需在链路上传输。
:::
