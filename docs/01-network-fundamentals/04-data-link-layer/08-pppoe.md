---
description: PPPoE（以太网上的点对点协议）让主机在以太网上发现接入集中器并建立 PPP 会话。PPPoE 首部和 PPP 协议字段共占 8 字节，因此以太网载荷上限为 1500 字节时，IP MTU 通常为 1492 字节。
---

# PPPoE：以太网上的点对点协议

[PPP](07-ppp.md) 链路只有两个端点，以太网上却可能有多台设备提供宽带接入服务。家用路由器发起 PPPoE（Point-to-Point Protocol over Ethernet）拨号时，第一帧该发给谁？

路由器先广播一份请求，开始**发现阶段（Discovery）**。它从应答中选定一台接入集中器（Access Concentrator，AC），取得对端的 MAC 地址和会话 ID。进入**会话阶段（PPP Session）** 后，双方就能在以太网上用单播帧传送 PPP 报文。[RFC 2516 第 3 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-3)

## 以太网封装与 PPPoE 首部

PPPoE 在 L2 数据链路层（Data Link Layer）直接使用 [Ethernet II](03-ieee-802-3-ethernet.md#length-type-与-ethernet-ii) 封装。下图以无 VLAN 标签的帧为例。以太网首部中的目的 MAC 指定接收方，源 MAC 标识发送方，EtherType 决定接收端如何解释 PPPoE 首部之后的内容。[RFC 2516 第 4 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-4)

```text
+---------+---------+-----------+----------+---------+---------+-------+
| Dst MAC | Src MAC | EtherType | PPPoE    | Payload | Padding | FCS   |
| 6 B     | 6 B     | 2 B       | 6 B      | N B     | 0+ B    | 4 B   |
+---------+---------+-----------+----------+---------+---------+-------+
                                |<-- PPPoE packet -->|

0x8863   [PPPoE header][TAG 1][TAG 2] ...
0x8864   [PPPoE header][PPP Protocol][Information][PPP Padding]
```

发现报文使用 `0x8863`，载荷由零个或多个标签（TAG）组成。会话报文使用 `0x8864`，载荷从 PPP 协议号开始。两者共用下面的 6 字节首部。左侧为相对首部起点的字节偏移，首部每行 16 位，多字节整数按网络字节序传输。

```text
                          1
      0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5
     +-------+-------+---------------+
0    |  VER  | TYPE  |     CODE      |
     +-------+-------+---------------+
2    |          SESSION_ID           |
     +-------------------------------+
4    |            LENGTH             |
     +-------------------------------+
6    |           Payload ...         |
     +-------------------------------+
```

| 字段 | 长度 | 含义与取值 |
| --- | --- | --- |
| `VER` | 4 位 | 版本号，占首字节的高 4 位，当前取 `1`。 |
| `TYPE` | 4 位 | 类型，占首字节的低 4 位，当前取 `1`。因此发现和会话报文的首字节都是 `0x11`。 |
| `CODE` | 1 字节 | 操作码。发现报文用它区分发起、提供服务、请求、确认和终止等操作。会话报文固定为 `0x00`。 |
| `SESSION_ID` | 2 字节 | 会话标识符。建立会话前填 `0x0000`，成功时由 AC 分配 `0x0001` 到 `0xfffe` 之间的值。`0xffff` 保留。 |
| `LENGTH` | 2 字节 | 仅计算 PPPoE 载荷的字节数，即图中的 `N`。PPPoE 首部、以太网首部、以太网填充和 FCS 均不计入。 |
| `Payload` | `LENGTH` 字节 | 发现报文中包括各标签的首部和值。会话报文中包括 PPP 的 `Protocol`、`Information` 和可选的 PPP 填充。 |

**两端的 MAC 地址和 `SESSION_ID` 共同标识一条会话。** 回程帧交换源和目的 MAC，沿用同一个会话 ID。同一对设备可以用不同的 ID 同时维持多条会话。只看会话 ID，无法在整个以太网中唯一确定一条会话。

## 发现报文的标签格式

每个标签都按类型、长度、值（Type-Length-Value，TLV）的顺序编码。`TAG_TYPE` 指定标签类型，`TAG_LENGTH` 只计算紧随其后的 `TAG_VALUE` 的字节数。前两个字段各占 2 字节，因此即使值为空，标签也占 4 字节。[RFC 2516 第 5 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-5)

```text
+--------------+----------------+--------------------------+
| TAG_TYPE     | TAG_LENGTH     | TAG_VALUE                |
| 2 B          | 2 B            | TAG_LENGTH B             |
+--------------+----------------+--------------------------+
|<------------------ 4 + TAG_LENGTH B -------------------->|
```

例如，`01 01 00 00` 是一个值为空的服务名标签，表示主机接受任意服务。若整份发现报文只有这一个标签，PPPoE 的 `LENGTH` 就是 `4`。接收端在 `LENGTH` 限定的范围内逐个解析标签，遇到未知类型时按 `TAG_LENGTH` 跳过它。

发现阶段有两组请求与应答。主机用 PADI 寻找服务，AC 用 PADO 报告能提供的服务。主机再用 PADR 请求建立会话，选中的 AC 用 PADS 确认。这些报文名中的 PAD 代表 PPPoE Active Discovery。

下表列出 RFC 2516 定义的标签。名称和错误说明使用 UTF-8 编码，末尾不加空字符。[RFC 2516 附录 A](https://www.rfc-editor.org/rfc/rfc2516.html#appendix-A) · [RFC 2516 勘误](https://www.rfc-editor.org/errata/rfc2516) · [IANA 的 PPPoE 参数表](https://www.iana.org/assignments/pppoe-parameters/pppoe-parameters.xhtml)

| `TAG_TYPE` | 名称 | 值与用途 |
| --- | --- | --- |
| `0x0000` | End-Of-List | 标记标签列表结束，长度必须为 0。报文可以省略这个标签。 |
| `0x0101` | Service-Name | 请求或提供的服务名。长度为 0 表示接受任意服务。 |
| `0x0102` | AC-Name | 区分不同接入集中器的名称。主机可据此选择 AC。 |
| `0x0103` | Host-Uniq | 主机自选的二进制值。主机可在 PADI 或 PADR 中携带，AC 必须在对应的 PADO 或 PADS 中原样回送，供主机匹配请求与应答。 |
| `0x0104` | AC-Cookie | AC 可在 PADO 中附带的二进制值。选中该 AC 的主机必须在 PADR 中原样带回，AC 可据此检查发起请求的 MAC 地址是否可达。 |
| `0x0105` | Vendor-Specific | 前 4 字节是厂商标识，首字节为 0，后 3 字节是按网络字节序编码的企业编号。其余内容由厂商定义。 |
| `0x0110` | Relay-Session-Id | 中继设备插入的标识。主机和 AC 在应答时必须原样带回。报文已有该标签时，中继设备不得重复添加。 |
| `0x0201` | Service-Name-Error | 无法提供请求的服务。值通常为空，也可说明拒绝原因。 |
| `0x0202` | AC-System-Error | AC 处理请求时出错，例如资源不足。可在 PADS 中携带错误说明。 |
| `0x0203` | Generic-Error | 遇到没有专用错误标签的不可恢复错误时使用，可在 PADO、PADR 或 PADS 中说明原因。 |

## 从广播发现到单播确认

假设家用路由器 A 充当 PPPoE 主机（Host），它的外网接口与两台 AC 位于同一广播域。A 广播一份 PADI，两台 AC 都能提供服务，于是 A 收到两份单播的 PADO。A 根据 AC 名称或服务列表选中 B 发来的那一份，把**这份 PADO 的源 MAC 用作 PADR 的目的 MAC**。A 无需预先知道 B 的 IP 地址，也无需用 [ARP](06-arp.md) 查询 B 的 MAC 地址。[RFC 2516 第 5.1–5.4 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-5.1)

| 报文 | `CODE` | `SESSION_ID` | 发送方向与标签要求 |
| --- | --- | --- | --- |
| PADI（Initiation，发起） | `0x09` | `0x0000` | 主机发往 `ff:ff:ff:ff:ff:ff`。必须恰好包含一个 Service-Name，可附带其他类型的标签。 |
| PADO（Offer，提供服务） | `0x07` | `0x0000` | AC 单播给主机。包含一个 AC-Name 和一个与 PADI 相同的 Service-Name，还可列出其他服务名。无法满足请求的 AC 不应答。 |
| PADR（Request，请求） | `0x19` | `0x0000` | 主机单播给选中的 AC。必须恰好包含一个 Service-Name，指定请求的服务。 |
| PADS（Session-confirmation，会话确认） | `0x65` | 成功时为新分配的 ID | AC 单播给主机。成功时恰好包含一个 Service-Name，表明接受的服务。若拒绝 PADR 中的服务名，必须携带 Service-Name-Error 并把会话 ID 置零。 |

主机发出的 PADI 连同 PPPoE 首部最多占 1484 字节。这样，在 1500 字节的以太网载荷中还留有 16 字节，足够中继设备添加一个含 4 字节标签头和 12 字节值的 Relay-Session-Id。[RFC 2516 第 5.1 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-5.1) · [附录 A](https://www.rfc-editor.org/rfc/rfc2516.html#appendix-A)

### 一次发现过程的报文字节

下面只列出 A 与 B 之间的四份示例报文。`*` 表示广播，`ID` 表示 `SESSION_ID`。每份报文从以太网的 EtherType 开始，右侧每行放一个完整标签，省略以太网填充和 FCS。

```text
             EtherType  VER/TYPE CODE   ID    LENGTH  TAGs
A -> * PADI    88 63       11     09   00 00   00 04   01 01 00 00

B -> A PADO    88 63       11     07   00 00   00 1b   01 01 00 00
                                                       01 02 00 04 41 43 2d 42
                                                       01 01 00 03 6e 65 74
                                                       01 04 00 04 a1 b2 c3 d4

A -> B PADR    88 63       11     19   00 00   00 0f   01 01 00 03 6e 65 74
                                                       01 04 00 04 a1 b2 c3 d4

B -> A PADS    88 63       11     65   00 2a   00 07   01 01 00 03 6e 65 74
```

A 的 PADI 接受任意服务。B 在 PADO 中回送空服务名，随后给出自己的名称 `AC-B`、可选的服务 `net` 和一个 AC-Cookie。四个标签合计 `4 + 8 + 7 + 8 = 27` 字节，对应 `LENGTH=0x001b`。其中 `net` 只占 3 字节，下一个标签紧接在 `74` 之后。

A 在 PADR 中明确选择 `net`，并把 `a1 b2 c3 d4` 原样带回。B 在 PADS 中确认 `net`，分配会话 ID `0x002a`。这份 PADS 仍使用 `0x8863`。**成功的 PADS 只表明 PPPoE 会话已经建立**，接下来双方才开始协商 PPP 链路参数。

如果等不到 PADO，主机应重发 PADI，并将等待时间加倍。如果发出 PADR 后等不到 PADS，主机应先按类似方式重发 PADR，重试若干次仍无应答再回到 PADI。[RFC 2516 第 8 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-8)

## 会话阶段如何承载 PPP

从第一份 PPP 报文起，A 和 B 之间的会话帧都采用单播，EtherType 改为 `0x8864`，PPPoE 的 `CODE` 固定为 `0x00`，`SESSION_ID` 保持 `0x002a`。以太网提供帧边界和帧校验，因此这里省去了[串行链路上的类 HDLC 帧](07-ppp.md#串行链路上的类-hdlc-帧)中的标志、地址、控制字段和 PPP 自己的 FCS。[RFC 2516 第 6 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-6)

### 从 LCP 协商到 IP 传输

假设 A 通过链路控制协议（LCP）请求把自己的最大接收单元（MRU）设为 1492 字节。下面是 A 发给 B 的一份 Configure-Request，从 EtherType 开始列出。

```text
EtherType  PPPoE header       PPP     LCP header    MRU option
88 64      11 00 00 2a 00 0a  c0 21   01 17 00 08   01 04 05 d4
```

- `88 64` 表示 PPPoE 会话报文。PPPoE 首部中的 `00 2a` 选中会话，`00 0a` 表示后面有 10 字节载荷。
- `c0 21` 是 PPP 的 `Protocol`，表示接下来的内容交给 LCP。扣除这 2 字节后，剩下 8 字节。
- `01 17 00 08` 中的 `01` 是 LCP 的 `Code`，表示配置请求，标识符为 `0x17`，报文总长为 8 字节。选项 `01 04 05 d4` 的类型是 MRU，长度为 4，值为 `0x05d4`（1492）。若 B 确认该选项，它限制的是 **B 发往 A** 的方向。

这份报文连同 PPPoE 首部只占 `6 + 10 = 16` 字节。无标签以太网帧还要补 30 字节，才能将数据与填充补到 46 字节。接收端根据 PPPoE 的 `LENGTH` 只取出 10 字节交给 PPP。[以太网帧的格式](03-ieee-802-3-ethernet.md#以太网帧的格式)

PPPoE 对 [LCP 配置选项](07-ppp.md#链路参数与协商方向)有专门的约束。RFC 2516 推荐使用 Magic-Number，不推荐使用协议字段压缩（PFC）。双方不得请求替代帧校验方式（FCS-Alternatives）、地址和控制字段压缩（ACFC）或异步控制字符映射（ACCM），收到这些选项时必须拒绝。[RFC 2516 第 7 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-7)

LCP 打开后，双方按协商结果决定是否执行 PAP 或 CHAP 等认证。认证成功或无需认证时，双方分别用 IPCP 和 IPv6CP 配置 IPv4 和 IPv6。只有对应的网络控制协议进入 `Opened` 状态，才能传送该协议的数据报。下图对比同一条会话中几种报文的开头。[PPP 的链路建立过程](07-ppp.md#lcp-如何建立链路) · [RFC 1661 第 3 节](https://www.rfc-editor.org/rfc/rfc1661.html#section-3)

```text
           EtherType  PPPoE header       Protocol   Information
LCP          88 64    11 00 00 2a 00 0a   c0 21     01 17 00 08 ...
IPCP         88 64    11 00 00 2a 00 0c   80 21     01 11 00 0a ...
IPv4         88 64    11 00 00 2a 05 d6   00 21     45 00 05 d4 ...
IPv6CP       88 64    11 00 00 2a 00 10   80 57     01 41 00 0e ...
IPv6         88 64    11 00 00 2a 05 d6   00 57     60 00 00 00 05 ac ...
```

例如，A 发往 `198.51.100.20` 的 IPv4 数据报经这条会话转发。以太网帧的目的 MAC 是 B 的地址，IPv4 首部中的目的地址仍是 `198.51.100.20`。B 先按 MAC 地址和会话 ID 找到对应的 PPP 链路，再根据 `00 21` 把数据报交给 IPv4 处理。即使 A 和 B 还在协商 IPv6CP，已经打开的 IPCP 也允许这份 IPv4 数据报通过。

## 为什么 PPPoE 的 IP MTU 常为 1492 字节

IP 的最大传输单元（MTU）限制接口能发出的单个 IP 数据报的长度。以太网载荷上限为 1500 字节时，PPPoE 首部占 6 字节，未压缩的 PPP 协议号占 2 字节。PPP 直接承载 IP 且无 PPP 填充时，留给完整 IP 数据报的空间为 **`1500 - 6 - 2 = 1492` 字节**。这就是 RFC 2516 对 PPP MTU 和协商的 MRU 规定的上限。[RFC 2516 第 7 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-7)

```text
|<---------------- Ethernet payload = 1500 B ---------------->|
+-------------+--------------+--------------------------------+
| PPPoE (6 B) | Proto (2 B)  | IPv4 datagram (1492 B)         |
+-------------+--------------+--------------------------------+
              |<----------- PPPoE LENGTH = 1494 B ----------->|
```

上例中的 IPv4 和 IPv6 数据报都占 1492 字节，加上 PPP 协议号后，PPPoE 的 `LENGTH` 都是 `0x05d6`（1494）。两份数据报自身的长度字段却不同。

- IPv4 的总长度 `05 d4` 从 `45` 开始计数，包含 IPv4 首部，值为 1492。
- IPv6 的载荷长度 `05 ac` 从 40 字节的基本首部之后算起，值为 `1492 - 40 = 1452`。[RFC 8200 第 3 节](https://www.rfc-editor.org/rfc/rfc8200.html#section-3)

如果 A 从局域网收到一个需要转发的 1500 字节单播数据报，而 PPPoE 出口的 IP MTU 为 1492，A 要根据 IP 版本和分片规则处理。

- **IPv4 允许分片时**，A 可以先将数据报分片，再把每个分片单独封装进一个 PPPoE 会话帧。
- **IPv4 的禁止分片位（DF）为 1 时**，A 丢弃数据报，通过 ICMP 目的不可达报文（类型 3，代码 4）向源主机报告下一跳 MTU 为 1492。[RFC 1191 第 4 节](https://www.rfc-editor.org/rfc/rfc1191.html#section-4)
- **IPv6 只允许源节点分片**。A 丢弃数据报，向源主机返回 ICMPv6 Packet Too Big，携带 MTU 值 1492。[RFC 8200 第 5 节](https://www.rfc-editor.org/rfc/rfc8200.html#section-5) · [RFC 4443 第 3.2 节](https://www.rfc-editor.org/rfc/rfc4443.html#section-3.2)

### 何时能承载 1500 字节的 IP 数据报

RFC 4638 定义了 PPP-Max-Payload 标签（`0x0120`），用来在发现阶段通告双向都支持的最大 PPP 载荷。标签值占 2 字节，与 MRU 使用相同的计数范围。下面的标签表示支持 1500 字节（`0x05dc`）。[RFC 4638 第 4 节](https://www.rfc-editor.org/rfc/rfc4638.html#section-4)

```text
TAG_TYPE   TAG_LENGTH   TAG_VALUE
01 20      00 02        05 dc
```

1. A 在 PADI 和 PADR 中携带这个标签。B 若支持超过 1492 字节的 MTU/MRU，就在 PADO 和 PADS 中分别原样回送。双方未在发现阶段确认支持更大值时，仍遵守 1492 字节的上限。
2. B 用 `min(标签值, 本端以太网接口 MTU - 8)` 算出 LCP 协商 MRU 的上限。实际 MRU 仍按 PPP 规则确定。即使标签值是 1500，若接口 MTU 只有 1500，计算结果仍是 1492。[RFC 4638 第 5.1 节](https://www.rfc-editor.org/rfc/rfc4638.html#section-5.1)
3. 要传送完整的 1500 字节 IP 数据报，A 到 B 之间的每一段以太网都要能承载至少 `6 + 2 + 1500 = 1508` 字节的载荷。双方可在 LCP 打开后发送与协商的 MRU 等长的 Echo-Request 检查路径。如果大报文没有应答，改用 1492 字节的请求却收到应答，发送方在这条会话中就不得再发送超过 1492 字节的 PPP 载荷。[RFC 4638 第 5.2 节](https://www.rfc-editor.org/rfc/rfc4638.html#section-5.2)

## 会话的检测与终止

如果 A 突然断电，B 可能仍保留会话。RFC 2516 建议 AC 在 LCP 打开期间不时发送 Echo-Request，根据 Echo-Reply 判断对端是否仍在响应。正常关闭时，双方应优先用 LCP 的 Terminate-Request 和 Terminate-Ack 结束 PPP 链路。LCP 终止后，双方必须停止使用该 PPPoE 会话。[RFC 2516 第 7 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-7) · [PPP 链路检测与关闭](07-ppp.md#链路检测与关闭)

当无法通过 PPP 正常关闭链路时，任一端都可以向对端单播 PADT（Terminate，终止）来结束已建立的会话。PADT 使用发现报文的 EtherType `0x8863`，`CODE` 为 `0xa7`，`SESSION_ID` 指定要终止的会话。它没有必需的标签。下图对比同一会话中的两种终止报文。[RFC 2516 第 5.5 节](https://www.rfc-editor.org/rfc/rfc2516.html#section-5.5)

```text
                       EtherType  PPPoE header       Protocol   LCP
LCP Terminate-Request    88 64    11 00 00 2a 00 06   c0 21     05 18 00 04
PADT                     88 63    11 a7 00 2a 00 00
```

第一行的终止请求仍在会话内传送，对端可以用 LCP 应答。第二行的 PADT 直接终止会话，`LENGTH=0` 表示没有标签。**一旦发出或收到 PADT，就不得再通过该会话发送任何 PPP 报文**，包括 LCP 的终止请求和应答。A 再次拨号时要从 PADI 开始重新发现 AC。
