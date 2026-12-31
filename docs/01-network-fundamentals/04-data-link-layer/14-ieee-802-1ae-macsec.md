---
description: MACsec（IEEE 802.1AE）为以太网帧提供完整性保护和可选的加密保护。启用重放保护后，接收端还会检查安全标签中的包号。即使帧通过了完整性校验，接收端也会丢弃包号低于接收下限的帧。
---

# IEEE 802.1AE MACsec：链路层安全协议

主机 A 接在交换机 S1 的 p1 端口上。A 通过 802.1X 认证后，S1 把 p1 划入 VLAN 100。A 要查询同一 VLAN 内主机 B 的 MAC 地址，于是广播一份 ARP 请求。如果这段链路没有启用加密，观察者就能从帧中直接读出 B 的 IPv4 地址 `192.0.2.20`。

现在让 A 和 S1 在这段链路上启用 [IEEE 802.1AE](https://1.ieee802.org/security/802-1ae/) 定义的 **MAC 安全协议（MAC Security，MACsec）**。它在 L2 数据链路层（Data Link Layer）为帧提供完整性保护和数据源认证，还可按需启用加密和重放保护。把数据全部加密后，观察者仍能看出这是一帧广播，却连标识 ARP 的 `08 06` 也看不到了。

## MACsec 帧格式

下图对照 A 发出的[普通以太网帧](03-ieee-802-3-ethernet.md#以太网帧的格式)与 MACsec 帧。这里采用 [IEEE 802.1AE-2018](https://standards.ieee.org/ieee/802.1AE/7154/) 的基本封装，链路上没有外层 VLAN 标签。`B` 表示字节，`n` 是原始数据的长度，不含 Length/Type 和以太网填充。

```text
+---------+---------+-------------+--------------+------+-----+
| Dst MAC | Src MAC | Length/Type | Data         | Pad  | FCS |
| 6 B     | 6 B     | 2 B         | n B          | 0+ B | 4 B |
+---------+---------+-------------+--------------+------+-----+

                    |<--------- MACsec PDU (MPDU) --------->|
+---------+---------+-----------+-------------+-------------+------+-----+
| Dst MAC | Src MAC | SecTAG    | Secure Data | ICV         | Pad  | FCS |
| 6 B     | 6 B     | 8 or 16 B | (2 + n) B   | 16 B        | 0+ B | 4 B |
+---------+---------+-----------+-------------+-------------+------+-----+
```

图中采用默认密码套件 GCM-AES-128。它使用 128 位密钥，采用高级加密标准（AES）的伽罗瓦计数器模式（Galois/Counter Mode，GCM）。MACsec 协议数据单元（MPDU）由安全标签、受保护数据和完整性校验值组成。[IEEE 802.1AE 第 9 章的帧格式](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=51) · [IEEE 802.1 工作组的 GCM-AES 示例](https://www.ieee802.org/1/files/public/docs2011/bn-randall-test-vectors-0511-v1.pdf#page=3)

- **目的 MAC 和源 MAC** 保留原值，参与完整性校验。即使由 S1 验证帧，目的 MAC 也可以是 B 的单播地址或广播地址。
- **SecTAG（Security TAG）** 插在源 MAC 之后，前两个字节 `88 e5` 是 MACsec 的 EtherType（`0x88e5`）。接收端从标签中取得查找密钥和检查帧序号所需的信息。标签本身可见，也受完整性保护。
- **Secure Data** 承载原帧的 **Length/Type 和数据**。只做完整性保护时，这些字节原样保留。全部加密时，密文从原 Length/Type 开始，长度不变。
- **ICV（Integrity Check Value）** 是发送端用密钥生成的认证标签。接收端用它验证两个 MAC 地址、SecTAG 和 Secure Data 的完整性。[ICV 的长度](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=54)由密码套件规定，范围为 8～16 字节，帧中没有单独的 ICV 长度字段。本节介绍的四种 GCM-AES 套件都使用 16 字节 ICV。
- **Pad 和 FCS** 由下层以太网处理。若封装后的帧仍不足最小帧长，以太网在 ICV 之后填充，再对从目的 MAC 到填充末尾的字节计算帧校验序列（FCS）。这两项都在 MPDU 之外。

FCS 用 CRC-32 检测传输差错，计算时无须密钥。即使 FCS 正确，接收端仍要**验证 ICV**，才能确认受保护的内容来自持有相应密钥的成员且未经改动。

### SecTAG 的字段

以下偏移从 SecTAG 开始算，多字节数值按高字节在前的顺序书写。安全通道标识符（Secure Channel Identifier，SCI）是唯一可省略的字段。把开头的 `88 e5` 计入 SecTAG，标签便有 8 字节和 16 字节两种长度。

```text
0               2          3       4              8                  16
+---------------+----------+-------+--------------+------------------+
| MACsec Type   | TCI / AN | SL    | PN           | SCI (optional)   |
| 88 e5         | 1 B      | 1 B   | 4 B          | 8 B              |
+---------------+----------+-------+--------------+------------------+

Bit       7     6     5     4     3     2     1     0
       +-----+-----+-----+-----+-----+-----+-----------+
TCI/AN |  V  | ES  | SC  | SCB |  E  |  C  |    AN     |
       +-----+-----+-----+-----+-----+-----+-----------+
SL     |  0  |  0  |           Short Length            |
       +-----+-----+-----------------------------------+
```

标签控制信息（TAG Control Information，TCI）占高 6 位，关联号（Association Number，AN）占低 2 位。下表用第 7 位表示最高位，位序采用 [IEEE 802.1AE-2018 对图 9-4 的勘误](https://1.ieee802.org/security/802-1ae-2018-cor1/)。

| 位 | 字段 | 含义 |
| --- | --- | --- |
| 7 | V（Version） | 版本位，本格式取 0。 |
| 6 | ES（End Station） | 置 1 时，用帧的源 MAC 作为 SCI 的系统标识。若 SCB 为 0，端口标识取 `00 01`。 |
| 5 | SC（SCI present） | 置 1 表示 PN 之后显式携带 SCI，此时 ES 和 SCB 都必须为 0。置 0 时 PN 后直接跟 Secure Data。 |
| 4 | SCB（Single Copy Broadcast） | 用于以太网无源光网络（EPON）的单副本广播通道，端口标识取保留值 `00 00`。普通以太网广播无需置这一位。 |
| 3 | E（Encryption） | 对业务帧，置 1 表示启用机密性保护，置 0 表示只做完整性保护。 |
| 2 | C（Changed Text） | 清零表示原数据保持不变且 ICV 长 16 字节。数据被变换或 ICV 长度不同时置 1。 |
| 1～0 | AN | 取值 0～3，在同一条安全通道内选择本帧使用的安全关联（Secure Association，SA）。 |

对这里的 GCM-AES-128，`E=0, C=0` 表示只认证，`E=1, C=1` 表示认证并加密。其他套件即使只认证，也可能因为 ICV 长度不同而取 `E=0, C=1`。`E=1, C=0` 是保留组合，接收端不会把它作为业务帧交给受控端口。[IEEE 802.1AE 第 9.5～9.9 节](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=52)

再往后读，接收端可以确定数据长度、帧序号和发送通道。

- **SL（Short Length）** 的高 2 位为 0。Secure Data 长 1～47 字节时，低 6 位填实际字节数。长度大于或等于 48 字节时，SL 填 0。非零的 SL 让接收端从 Secure Data 起点准确找到 ICV，即使 ICV 后面还有以太网填充。`SL=0` 时，接收端从去掉 FCS 后的帧尾按约定长度取出 ICV。
- **PN（Packet Number）** 是发送方在当前 SA 上为帧分配的包号。采用 32 位包号时，PN 从 1 开始逐帧递增。扩展包号套件仍只在这里传送 64 位包号的低 32 位。
- **SCI** 由 6 字节系统标识和 2 字节端口标识组成。系统标识使用分配给发送系统的全局唯一 MAC 地址，端口标识区分该系统上的 MAC 安全实体（MAC Security Entity，SecY）。点到点链路上，若双方已通过密钥协商确定了唯一的对端通道，帧中可以省略 SCI。

### 哪些字节能直接读到

启用加密时，双方还可以约定**机密性偏移量（Confidentiality Offset）**。它从 Secure Data 的开头算起，指定前多少字节保持明文。这部分仍参与完整性校验。支持这一选项的实现可使用 0、30 或 50 字节的偏移量。[IEEE 802.1AE 对偏移量的说明](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=74)

以承载 IPv4 和 UDP 的无标签帧为例，假设 IPv4 首部没有选项，UDP 数据足够长。

```text
Secure Data
0            2                22           30
+------------+----------------+------------+------------------+
| Type 08 00 | IPv4 Header    | UDP Header | UDP Data         |
| 2 B        | 20 B           | 8 B        | ...              |
+------------+----------------+------------+------------------+
```

偏移量为 0 时，连 `08 00` 也加密。偏移量为 30 时，链路上能读到两个 IP 地址和 UDP 端口号，加密从 UDP 数据开始。**偏移量按字节计算**，如果 IPv4 首部带有选项，30 字节的位置就会落在别处。SecTAG 中没有偏移量字段，单看 E 位无法确定密文从哪个字节开始。

## 从一帧广播中读出 MACsec 封装

A（`192.0.2.10/24`）发出的 ARP 请求以 `ff:ff:ff:ff:ff:ff` 为目的 MAC，查询 B（`192.0.2.20/24`）的 MAC 地址。假设 A 在以太网填充之前执行 MACsec 封装，显式携带 SCI，使用 GCM-AES-128，机密性偏移量为 0。

下面构造一帧 A 发往 S1 的报文。左列是从目的 MAC 开始的十进制字节偏移，中间是链路上传输的十六进制字节。示例保留了抓包时常被网卡去掉的 FCS。

```text
Offset  Hex                                              Field
     0  ff ff ff ff ff ff                                Dst MAC
     6  02 00 00 00 00 0a                                Src MAC
    12  88 e5                                            MACsec Type
    14  2d                                               TCI / AN
    15  1e                                               SL
    16  00 00 00 2a                                      PN
    20  00 00 5e 00 53 0a 00 01                          SCI
    28  f9 03 39 50 87 50 e3 b6 f4 4c 62 0b bf 6c 20 46  Secure Data
    44  f1 38 fd 94 c9 71 51 3b 05 3e be 88 46 92
    58  00 30 0a f0 62 b2 7d f4 c7 0a dd ec 3e 47 5b 11  ICV
    74  fd 29 e7 c4                                      FCS
```

从偏移 12 读到 `88 e5` 后，先拆开紧随其后的 `2d`。

```text
         V   ES   SC  SCB   E    C    AN
0x2d     0    0    1    0   1    1    01
```

1. **确定数据起点。** SC 位为 1，SecTAG 占 16 字节，因此 Secure Data 从偏移 `12 + 16 = 28` 开始。E 和 C 都为 1，AN 为 1。
2. **定位 ICV。** SL 为 `0x1e = 30`，所以偏移 28～57 是 30 字节密文。ICV 从偏移 58 开始，占 16 字节。此时已满足以太网的最小帧长，后面直接跟 4 字节 FCS。
3. **读出包号和发送通道。** PN 为 `0x2a = 42`。SCI 的系统标识是 `00:00:5e:00:53:0a`，端口标识是 1。这里从 [RFC 9542 第 2.1.4 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-2.1.4) 的文档地址段选取系统标识，特意让它与帧的源 MAC 不同。

读到这里，S1 只知道帧头标明的源地址、保护方式和数据长度等信息。要确认帧的来源、读出请求的目标地址，S1 还要根据 SCI 和 AN 找到密钥，完成验证和解密。

### S1 如何找到安全关联

A 的接口和 S1 的 p1 各有一个 SecY，负责发送时保护帧、接收时验证帧。通过 MACsec 安全通信的一组成员构成一个安全连接关联（Secure Connectivity Association，CA）。本例的 CA 只有 A 和 S1 两个成员，各建立一条**单向**的安全通道（Secure Channel，SC）。这里的 SC 表示通道本身，前面 TCI 中的 SC 位只表示是否携带通道标识。[IEEE 802.1AE 第 7.1 节](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=38)

```text
+------------+                                      +------------+
| A          |     SCI = 00:00:5e:00:53:0a / 1      | S1 (p1)    |
|      Tx SC +------------------------------------->+ Rx SC      |
|            |                                      |            |
|      Rx SC +<-------------------------------------+ Tx SC      |
|            |     SCI = 00:00:5e:00:53:01 / 1      |            |
+------------+                                      +------------+
```

每条 SC 可以先后使用多个 SA。一个 SA 在其生存期内使用同一把安全关联密钥（Secure Association Key，SAK），并维护自己的包号状态。接收端可以在换钥期间同时保留新旧两个 SA。

S1 先用 SCI 找到从 A 到 S1 的接收通道，再用 `AN=1` 选出该通道上的接收 SA，取得 SAK 和可接受的包号范围。反方向使用另一条 SC，即使两端共享同一把 SAK，也各自分配包号。**只给出 AN 和 PN，无法唯一确定一帧属于哪条通道。**

### 验证并还原 ARP 请求

假设包号 42 通过了初步的重放检查。对本例的 GCM-AES-128，S1 把 8 字节 SCI 和 4 字节 PN 依次拼接成 12 字节初始化向量（Initialization Vector，IV）。即使 SecTAG 省略 SCI，双方也要用约定的 SCI 构造 IV。[IEEE 802.1 工作组的 GCM-AES-128 加密示例](https://www.ieee802.org/1/files/public/docs2011/bn-randall-test-vectors-0511-v1.pdf#page=9)

```text
SAK   00 01 02 03 04 05 06 07 08 09 0a 0b 0c 0d 0e 0f
IV    00 00 5e 00 53 0a 00 01 00 00 00 2a
      +-------- SCI --------+ +-- PN ---+
```

这里列出的 SAK 仅用于复算示例，MACsec 业务帧不携带密钥。偏移 0～27 的两个 MAC 地址和 SecTAG 是附加认证数据（Additional Authenticated Data，AAD）。S1 用这把密钥和 IV，结合 AAD、密文和 ICV 执行认证解密。通过验证和重放检查后，S1 得到以下 30 字节。

```text
08 06 | 00 01 | 08 00 | 06   | 04   | 00 01
Type  | HTYPE | PTYPE | HLEN | PLEN | OPER

02 00 00 00 00 0a | c0 00 02 0a | 00 00 00 00 00 00 | c0 00 02 14
SHA               | SPA         | THA               | TPA
```

开头的 `08 06` 是原帧的 EtherType，余下 28 字节是 [ARP 报文](06-arp.md#封装与报文格式)。操作码 `00 01` 表示请求，最后的 `c0 00 02 14` 是目标 IPv4 地址 `192.0.2.20`。这就是 SL 为 30 的原因。

如果双方改用只做完整性保护的方式，仍显式携带 SCI 且 AN 为 1，TCI/AN 就是 `0x21`。这时在偏移 28 可以直接读到 `08 06`，帧尾仍有 ICV。**看到 `88 e5` 能认出 MACsec 封装，判断是否加密还要读 E 位。**

## ICV 正确的帧为什么还会被丢弃

如果前面那帧广播在链路上出现两次，原帧与副本的每个字节都相同，ICV 也相同。仅靠完整性验证无法区分两者。为此，S1 可以启用**重放保护（Replay Protection）**，为每个接收 SA 维护一个可接受的 PN 下限。

### 重放窗口如何移动

假设 S1 使用严格验证（`validateFrames = Strict`），打开重放保护，暂不考虑换钥和密钥管理协议对下限的调整。每收到一帧，S1 先检查 PN 是否低于当前下限。低于下限就丢弃，其余帧继续验证。**只有验证通过的帧才能推动窗口前移。** [IEEE 802.1 工作组对重放窗口的说明](https://www.ieee802.org/1/files/public/docs2012/aebw-seaman-xpn-recovery-0612-v02.pdf#page=2)

用 `nextPN` 表示到目前为止通过验证的最大 PN 加 1，窗口大小为 `W`。初始下限为 1 时，可以这样计算新的下限。

```text
lowestPN = max(1, nextPN - W)
```

假设 S1 刚接受了包号 42，`nextPN = 43`。接下来依次到达 44、43、40 三帧，ICV 都正确。比较两种窗口设置。

| 事件 | 窗口为 0 | 窗口为 4 |
| --- | --- | --- |
| 刚收到 42 | 下限为 43。 | 下限为 39。 |
| 44 先到 | 接受，下限升到 45。 | 接受，下限升到 41。 |
| 43 后到 | 43 小于 45，丢弃。 | 接受，下限仍为 41。 |
| 40 到达 | 40 小于 45，丢弃。 | 40 小于 41，丢弃。 |

窗口为 0 时，PN 必须严格递增，允许中间跳号，接收端不会停下来等 43。窗口为 4 时，迟到的 43 可以通过，交付次序是 44、43。MACsec 不负责把数据重新排好序。

放宽窗口也有代价。按上述下限判断，若此时再次收到 42，它仍在窗口内，可能再次通过验证。**非零窗口容忍一定程度的乱序，也允许窗口内的重放。** 对存在不同优先级队列的链路，还可以把可能相互超越的流量分到不同的发送 SC，各自检查包号。[IEEE 802.1AE 对多条发送通道的说明](https://1.ieee802.org/security/802-1ae/)

### 从接收计数器判断丢帧原因

仍以严格验证、启用重放保护为例。S1 可以在验证业务帧的不同阶段丢弃该帧。下表列出相应的 [SecY 计数器](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=65)。

| 计数器 | 检查结果 | 在本例中可能看到的情况 |
| --- | --- | --- |
| `InPktsNoTag` | 业务帧缺少 SecTAG。 | A 直接发送了 EtherType 为 `0x0806` 的 ARP 帧。 |
| `InPktsBadTag` | MACsec 格式不合法。 | SC 位表明存在 SCI，但帧长不足以容纳指定的字段。 |
| `InPktsNoSCI` | 无法找到对应的接收 SC。 | 帧中携带的 SCI 与 p1 已建立的通道都不匹配。 |
| `InPktsNotUsingSA` | 通道存在，但 AN 对应的 SA 未启用接收。 | A 已切换到新 AN，S1 还没启用对应的接收 SA。 |
| `InPktsLate` | PN 低于可接受的下限。 | 窗口为 0 时，43 在 44 之后到达。 |
| `InPktsNotValid` | ICV 验证失败。 | 两端为同一关联安装的密钥不一致，或受保护的内容有改动。 |

例如，`InPktsLate` 增长只能说明收到的帧太旧。要区分正常乱序和重复到达，还要对照同一 SCI、同一 SA 上的包号序列。

## 802.1X 如何为 MACsec 建立和更换密钥

A 和 S1 必须持有相同的 SAK，才能收发上面这帧受保护的 ARP 请求。认证成功时，A 收到的 EAP-Success 报文只有 4 字节，里面没有密钥。双方可以通过 [IEEE 802.1X](https://1.ieee802.org/security/802.1x/) 定义的 MACsec 密钥协商协议（MACsec Key Agreement，MKA）建立安全关联。

### 从认证结果到数据密钥

假设 A 使用 EAP-TLS 向认证服务器证明身份。S1 在两者之间转交 EAP 报文，与 A 之间使用 EAPOL，与认证服务器之间使用 RADIUS。A 和服务器分别从 TLS 会话导出主会话密钥（Master Session Key，MSK），服务器再通过受保护的认证后端把相应的密钥材料交给获授权的 S1。[RFC 9190 第 2.3 节](https://www.rfc-editor.org/rfc/rfc9190.html#section-2.3) · [RFC 5247 的 EAP 密钥管理框架](https://www.rfc-editor.org/rfc/rfc5247.html)

1. **确定双方共享的密钥。** A 和 S1 利用 MSK 派生连接关联密钥（Connectivity Association Key，CAK），并结合 EAP 会话标识等信息派生密钥名（CAK Name，CKN）。S1 可以从 RADIUS 服务器返回的 EAP-Key-Name 属性中取得 EAP 会话标识。两台交换机之间也可以预先配置相同的 CAK 和 CKN。[RFC 7268 第 2.2 节](https://www.rfc-editor.org/rfc/rfc7268.html#section-2.2)
2. **发现并验证对端。** 双方用 CAK 和 CKN 派生完整性校验密钥（Integrity Check Value Key，ICK）和密钥加密密钥（Key Encrypting Key，KEK）。MKA 协议数据单元（MKPDU）以明文携带 CKN。接收端据此找到相应的 CAK，用对应的 ICK 验证报文。双方通过相互通告确认对端在线。[IEEE 802.1 工作组对 CKN 的说明](https://www.ieee802.org/1/files/public/docs2022/x-seaman-ckns-kmds-1022-v0.pdf#page=2)
3. **分发 SAK。** 参与方选出密钥服务器（Key Server），假设本例选中 S1。S1 选择双方支持的密码套件，生成 SAK，用 KEK 封装后放入 MKPDU 的 Distributed SAK 参数集。A 验证报文、解封 SAK，并把它安装到本地 SecY。双方通过 SAK Use 参数集通告密钥的收发状态。[IEEE 802.1 工作组的密钥分发示例](https://www.ieee802.org/1/files/public/docs2025/x-seaman-mka-optimizations-0325-v06.pdf#page=4)

这里的密钥服务器是链路上的 MKA 参与方。后端的 RADIUS 服务器负责验证 A 的身份，无须参与每次 SAK 更换。**ICK 用于验证 MKA 控制报文，SAK 用于保护 MACsec 业务帧。**

在 A 和 S1 之间，从源 MAC 之后的几个字节就能区分这三种流量。

| 起始字节 | 承载内容 | 在本例中的用途 |
| --- | --- | --- |
| `88 8e 03 00` | EAPOL 版本 3，类型 EAPOL-EAP | 传送 EAP-TLS 请求、响应和最终的 EAP 结果。 |
| `88 8e 03 05` | EAPOL 版本 3，类型 EAPOL-MKA | 发现对端、分发 SAK、协调换钥。 |
| `88 e5 2d 1e` | MACsec 的 EtherType、TCI/AN 和 SL | 传送前面那份受保护的 ARP 请求。 |

前两种流量经[非受控端口](13-ieee-802-1x.md#端口未授权时-认证报文怎样通过)收发。若接入策略要求必须启用 MACsec，即使 A 已收到 EAP-Success，双方也要等相应的收发 SA 就绪，才通过受控端口传送受保护的业务帧。

### 换钥时如何处理仍在路上的帧

假设 A 和 S1 正在使用 `AN=1` 的旧 SA，S1 要为下一把 SAK 分配 `AN=2`。下图只画出一次正常换钥中的关键事件，箭头表示 MKA 通告。

```text
A                                               S1 (Key Server)
|                                                    |
| <------- Distributed SAK (new key, AN=2) --------- |
| -------- SAK Use (AN=2, receive ready) ----------> |
| <------- SAK Use (AN=2, transmitting) ------------ |
| -------- SAK Use (AN=2, transmitting) -----------> |
|                                                    |
```

S1 分发新密钥后，A 先启用新 SA 的接收功能，并通知 S1。S1 得知 A 已能接收，开始用新 SA 发送并通告这一变化。A 随后也切换发送 SA。过渡期间，接收端暂时保留旧 SA，以便验证仍在途中的旧帧。过渡期结束后，接收端停用旧 SA。[IEEE 802.1 工作组的换钥时序](https://www.ieee802.org/1/files/public/docs2025/x-seaman-mka-optimizations-0325-v06.pdf#page=5)

此时 S1 可能先收到 A 用新 SA 发来的 `AN=2, PN=1`，再收到旧 SA 的 `AN=1, PN=5000`。它按 AN 分别查找两套接收状态，旧 SA 上的 5000 不会把新 SA 的包号下限推高。旧 SA 退出使用后，后续换钥还可以复用这个 AN。

### 为什么要在包号用尽前换钥

GCM 要求同一把密钥下的 IV 不重复。回看前面的 IV，它只由 SCI 和 PN 组成，**AN 不在 IV 里**。因此在同一条 SC 上，只换 AN 并把 PN 重置为 1，仍会在原密钥下重复使用 IV。发送方必须在包号用尽前切换到新的 SAK，否则就要停止用该 SA 发送。

| 密码套件 | SAK 长度 | 完整 PN | SecTAG 中的 PN |
| --- | --- | --- | --- |
| GCM-AES-128 | 128 位 | 32 位 | 全部 32 位 |
| GCM-AES-256 | 256 位 | 32 位 | 全部 32 位 |
| GCM-AES-XPN-128 | 128 位 | 64 位 | 低 32 位 |
| GCM-AES-XPN-256 | 256 位 | 64 位 | 低 32 位 |

32 位包号的取值范围为 1 到 `0xffffffff`。假设同一个发送 SA 每秒保护 1000 万帧，耗尽包号只需 `4 294 967 295 / 10 000 000 ≈ 429.5` 秒。把密钥从 128 位加长到 256 位并不会延长这段时间。

[扩展包号（Extended Packet Numbering，XPN）](https://1.ieee802.org/security/802-1aebw/)把计数范围扩展到 64 位。接收端结合收到的低 32 位和本地包号状态恢复高 32 位。举例来说，完整 PN 从 `00000000 ffffffff` 增加到 `00000001 00000000` 时，线上字段从全 1 变成全 0，完整包号仍在递增。[扩展包号的恢复](https://www.ieee802.org/1/files/public/docs2012/aebw-seaman-xpn-recovery-0612-v02.pdf#page=3)

XPN 套件也使用 96 位 IV。双方把 32 位短安全通道标识符（Short Secure Channel Identifier，SSCI）和 64 位完整 PN 拼接，再与 96 位盐值（Salt）按位异或。SSCI 和盐值由密钥管理过程确定，**SecTAG 不需要为 XPN 增加字节**。[SSCI 的分配](https://www.ieee802.org/1/files/public/docs2016/ck-seaman-ssci-maintenance-0816-v03.pdf#page=1) · [XPN 套件的 IV 构造](https://www.ieee802.org/1/files/public/docs2025/x-seaman-mka-optimizations-0325-v06.pdf#page=11)

## ARP 请求离开 S1 之后

回到开头的广播。假设只有 A 和 S1 的 p1 之间启用 MACsec，S1 和 S2 的干道允许 VLAN 100 通过，B 接在 S2 的无标签端口上。

```text
A ========== S1 -------------------- S2 ---------- B
    MACsec          802.1Q VLAN 100       Untagged
```

| 观察位置 | 源 MAC 之后的字节 | 能否直接读到目标 IPv4 地址 |
| --- | --- | --- |
| A → S1 | `88 e5 2d 1e 00 00 00 2a ...` | 不能。ARP 报文和它的 EtherType 都已加密。 |
| S1 → S2 | `81 00 00 64 08 06 ...` | 能。S1 验证并解密，按 p1 的归属把请求划入 VLAN 100，从干道发出带标签的帧。 |
| S2 → B | `08 06 ...` | 能。S2 从接入端口发出无标签帧，B 收到普通 ARP 请求。 |

B 回送单播应答时，S1 从干道收到的源 MAC 是 B 的 `02:00:00:00:00:0b`。S1 从 p1 发出应答时保留这个源 MAC，但使用 **S1 的发送 SC**，显式携带的 SCI 为 `00:00:5e:00:53:01 / 1`。A 验证成功，能确认这段链路上的帧由持有相应密钥的对端发出。B 没有参加 A 和 S1 之间的密钥协商。

### 干道上的 VLAN 标签是否可见

如果 S1 和 S2 也启用 MACsec，它们可以建立独立的安全通道。S1 先给请求加上 VID 为 100 的 802.1Q 标签，再把带标签的帧交给干道上的 SecY。机密性偏移量为 0 时，下面方括号中的字节一起加密。[IEEE 802.1AE 的 VLAN 封装示例](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=80)

```text
S1 -> S2    Dst MAC | Src MAC | SecTAG | [81 00 00 64 08 06 ARP ...] | ICV
```

此时 S2 要先验证、解密，才能读到 VID 100。如果两台交换机之间经过运营商网络，运营商也可以在这份 MACsec 帧外再加一个服务 VLAN 标签，用它转发帧。这个外层标签位于 `88 e5` 之前，沿途可见，也不受这份 ICV 保护。运营商在把帧交给 S2 之前去掉外层标签，S2 仍能验证 S1 生成的 ICV。[外层 VLAN 标签的位置](https://www.ieee802.org/1/files/public/docs2025/new-bidgoli-macsec-enhanced-0725-v05.pdf#page=3) · [跨桥接网络传输的条件](https://www.ieee802.org/1/files/public/docs2015/ae-seaman-ede-interop-0815-v01.pdf#page=1)

因此，判断保护范围要看**哪两个 SecY 生成和验证这份 ICV**。即使每段链路都使用 MACsec，逐段解密再加密的交换机仍能读到原始数据。

## 帧长与 MTU

假设 A 现在发送一份 1500 字节的 IP 数据报。下表仍使用 16 字节 ICV，帧长从目的 MAC 算到 FCS，不计前导码、帧起始定界符和帧间间隔。

| 封装 | 帧长计算（字节） | 总长 |
| --- | --- | --- |
| 普通无标签以太网 | `12 + 2 + 1500 + 4` | 1518 字节 |
| MACsec，省略 SCI | `12 + 8 + (2 + 1500) + 16 + 4` | 1542 字节 |
| MACsec，携带 SCI | `12 + 16 + (2 + 1500) + 16 + 4` | 1550 字节 |
| MACsec，携带 SCI，保护一层 VLAN 标签 | `12 + 16 + (4 + 2 + 1500) + 16 + 4` | 1554 字节 |

原 EtherType 已计入 Secure Data，新增开销就是 SecTAG 和 ICV，共 **24 或 32 字节**。如果 A 到 S1 的链路最多只能承载含 FCS 的 1518 字节帧，显式携带 SCI 时，留给 IP 数据报的空间为 `1518 - 12 - 16 - 2 - 16 - 4 = 1468` 字节。要保留 1500 字节的 IP MTU，这段链路的两端就要支持至少 1550 字节的帧。MACsec 不会把超长帧拆成几帧发送。[IEEE 802.1AE 第 10.5 节](https://www.ieee802.org/1/files/public/docs2010/new-seaman-1AE-markup-for-gcm-aes-256-0710-v2.pdf#page=64)

再算开头那份 ARP 请求。普通无标签帧需要 18 字节填充，帧长为 64 字节。本例在填充前执行 MACsec 封装，帧长变成 `12 + 16 + 30 + 16 + 4 = 78` 字节，已经无须填充。链路上实际只增加了 `78 - 64 = 14` 字节。**短帧原有的填充抵消了部分封装开销**，所以 ARP 能正常往返，还不足以说明链路能承载 1500 字节的 IP 数据报。
