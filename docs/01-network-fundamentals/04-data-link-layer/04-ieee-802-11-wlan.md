---
description: IEEE 802.11 规定了站点如何接入无线局域网（WLAN）和共享无线信道。接收端根据 MAC 数据帧中的 To DS 和 From DS 标志判断各地址字段分别代表哪台设备。
---

# IEEE 802.11 WLAN：无线局域网

IEEE 802.11 定义了无线局域网（Wireless Local Area Network，WLAN）的介质访问控制（MAC）和[物理层（PHY）](../03-physical-layer.md)规范。MAC 子层规定站点如何组织和寻址帧、共享信道、确认和重传帧。数据帧的地址字段既能标识无线一跳的收发双方，也能标识数据在二层网络中的源和目的。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/)

## 802.11 MAC 帧的格式

下图按发送顺序展示协议版本为 `0` 的常见非 Mesh 数据帧，两行字段依次相接。`B` 表示字节，带 `*` 的字段按条件出现。从 Frame Control 到 Sequence Control 共 24 字节。解析时先读 Frame Control，再根据其中的子类型和标志判断首部有多长。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [NI 的数据帧格式图](https://www.ni.com/en/support/documentation/supplemental/15/labview-communications-802-11-application-framework-1-1-white-pa.html)

```
+---------+-------------+--------+--------+--------+----------+
| Frame   | Duration/ID | Addr 1 | Addr 2 | Addr 3 | Sequence |
| Control |     2 B     |  6 B   |  6 B   |  6 B   | Control  |
|   2 B   |             |        |        |        |   2 B    |
+---------+-------------+--------+--------+--------+----------+

+----------+----------+----------+------------+-------+
| Addr 4 * | QoS      | HT       | Frame Body | FCS   |
|   6 B    | Control* | Control* | Variable   |  4 B  |
|          |   2 B    |   4 B    |            |       |
+----------+----------+----------+------------+-------+
```

| 字段 | 内容与解析条件 |
| --- | --- |
| Frame Control（2 B） | 协议版本、帧类型、子类型以及方向、重传和保护等标志。 |
| Duration/ID（2 B） | 在常见的 Duration 编码中，最高位为 `0`，其余 15 位表示本帧结束后为本次交换预留的微秒数。例如一次 Data/ACK 交换的数据帧可预留 `SIFS + ACK 发送时长`。PS-Poll 用同一位置携带 AID，最高两位为 `1`，低 14 位为 AID。 |
| Addr 1（6 B） | 当前无线一跳的接收地址（RA）。 |
| Addr 2（6 B） | 当前无线一跳的发送地址（TA）。 |
| Addr 3（6 B） | 由 `To DS` 和 `From DS` 决定，携带 BSSID、二层源地址（SA）或二层目的地址（DA）。 |
| Sequence Control（2 B） | 低 4 位是从 `0` 开始的分片号，高 12 位是序列号。同一个数据单元的各分片共享序列号，通过分片号区分。重传时沿用原序列号和分片号，接收端结合 `Retry` 等信息识别重复帧。 |
| Addr 4（6 B，可选） | 在[四地址数据帧](#四个地址字段如何解释)中，`To DS=1` 且 `From DS=1`，这里携带二层源地址。 |
| QoS Control（2 B，可选） | 出现在 QoS 数据子类型中，携带流量标识、确认策略和聚合标志等信息。 |
| HT Control（4 B，可选） | 在适用的 QoS 数据帧中由 `+HTC` 标志指示，携带链路适配、设备运行模式或缓冲状态等控制信息，具体内容由变体决定。 |
| Frame Body（可变长度） | 普通数据帧可携带一个 MSDU（MAC 服务数据单元）或其分片，聚合时可以携带 A-MSDU。帧体受保护时按相应的保护机制封装。Null 和 QoS Null 子类型的帧体为空。 |
| FCS（4 B） | 对整个 MAC 首部和帧体计算出的 CRC-32。接收端用它检测传输差错。 |

字段的位置和含义随帧类型变化。管理帧用于发现网络、认证和关联，控制帧协助无线收发，数据帧可承载 IPv4、IPv6 或 ARP 等上层报文。例如 ACK 属于控制帧，依次携带 Frame Control（2 B）、Duration（2 B）、RA（6 B）和 FCS（4 B）。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Cisco 的 802.11 帧类型说明](https://www.cisco.com/c/en/us/support/docs/wireless-mobility/80211/200527-Fundamentals-of-802-11-Wireless-Sniffing.html) · [NI 的 ACK 帧格式图](https://www.ni.com/en/support/documentation/supplemental/15/labview-communications-802-11-application-framework-1-1-white-pa.html)

### Frame Control 的位含义

`B0` 是第一个字节的最低位，`B8` 是第二个字节的最低位。下表按常见数据帧的布局解释各位。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Wireshark 的 802.11 字段参考](https://www.wireshark.org/docs/dfref/w/wlan.html)

| 位 | 子字段 | 含义 |
| --- | --- | --- |
| `B0–B1` | Protocol Version | 选择帧格式版本。本节的帧使用 `0`。 |
| `B2–B3` | Type | `0` 为管理帧，`1` 为控制帧，`2` 为数据帧，`3` 为扩展帧。 |
| `B4–B7` | Subtype | 在选定的类型中区分具体格式。对 `Type=2`，`0` 是 Data，`8` 是 QoS Data，`12` 是 QoS Null。 |
| `B8` | To DS | 数据发往分布系统（DS）时置 `1`。 |
| `B9` | From DS | 数据来自分布系统时置 `1`。 |
| `B10` | More Fragments | `1` 表示同一数据单元后面还有分片。 |
| `B11` | Retry | `1` 表示当前帧是先前帧的重传。 |
| `B12` | Power Management | 终端用它通告本次交换成功完成后所处的电源管理模式，`0` 为活动模式，`1` 为节能模式。 |
| `B13` | More Data | 例如 AP 向节能站点发送数据时，可用 `1` 告知还有待交付的缓存数据。 |
| `B14` | Protected Frame | 数据帧中，`1` 表示帧体经过链路层保护机制封装。 |
| `B15` | +HTC/Order | 在适用的 QoS 数据帧中作为 `+HTC` 解释，`1` 表示含 HT Control。在早期的非 QoS 数据帧中，`Order` 用于指示严格有序的交付服务。 |

例如，帧的前两个字节是 `88 01`，则 `Type=2`、`Subtype=8`，表示 QoS Data，第二字节的最低位给出 `To DS=1`，其他标志位为 `0`。这个帧的 MAC 首部由基本的 24 字节和 2 字节 QoS Control 组成，帧体从偏移 `26` 开始。

### QoS Control 与 HT Control 的内容

QoS Control 的 16 位按下表解释。部分位需要结合帧子类型以及发送方是 AP 还是终端来解析。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Wireshark 的 QoS 字段参考](https://www.wireshark.org/docs/dfref/w/wlan.html) · [RFC 8325 第 6.2 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.2)

| 位 | 子字段 | 含义 |
| --- | --- | --- |
| `B0–B3` | TID | 流量标识符。常见的 `0`–`7` 对应用户优先级（UP），再映射到 EDCA 的四种访问类别。 |
| `B4` | EOSP 或高字节解释标志 | AP 可用 EOSP（End of Service Period）标记节能服务周期结束。在适用的终端上行帧中，`0` 让高字节表示请求的发送机会时长，`1` 让高字节表示队列长度。 |
| `B5–B6` | Ack Policy | 按 `B6:B5` 读取，`00` 表示普通 ACK 或隐式请求 Block Ack，`01` 表示无 ACK，`10` 表示无显式确认或按调度流程确认，`11` 表示 Block Ack。 |
| `B7` | A-MSDU Present | 在携带数据的子类型中，`1` 表示帧体含多个 MSDU 聚合成的 A-MSDU，按子帧依次读取各自的 DA、SA、长度和数据。`0` 表示按单个 MSDU 或其分片读取。 |
| `B8–B15` | 依上下文解释 | 例如，终端可报告队列长度或请求的发送机会时长，AP 可通告节能缓冲状态。 |

例如，单独发送的单播 QoS Data 帧可以将 QoS Control 填成 `06 00`。此时 TID 为 `6`，对应语音访问类别，确认策略为普通 ACK，帧体包含一个 MSDU 或其分片。[RFC 8325 第 6.2 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.2)

HT Control 的常见变体通过开头两位区分。`B0=0` 表示 HT 变体，`B0=1`、`B1=0` 表示 VHT 变体，`B0=1`、`B1=1` 表示 HE 变体。HT 和 VHT 变体可携带链路适配反馈。HE 变体的其余 30 位是 A-Control，其中的控制项各自带有 Control ID，指明内容是运行模式、缓冲状态等哪一种控制信息。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Rohde & Schwarz 的 HT Control 变体说明](https://cdn.rohde-schwarz.com.cn/pws/dl_downloads/pdm/cl_manuals/user_manual/1178_8220_01/SMBVB_WLAN_UserManual_en_10.pdf#page=79)

## 数据帧如何寻址

### 站点、接入点与分布系统

在常见的基础设施模式下，笔记本等终端作为非 AP 站点（STA）关联到接入点（AP）。一个 AP 和与其关联的终端构成一个基本服务集（BSS），由 48 位的 BSSID 标识。SSID 是用户选择网络时看到的名称。同一个无线网络可以用多个 BSS 提供覆盖，这些 BSS 可以共用一个 SSID，各自使用自己的 BSSID。分布系统（DS）连接 BSS，并可将流量交付到有线局域网。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [RFC 8325 术语表](https://www.rfc-editor.org/rfc/rfc8325.html#section-1.3)

下面设笔记本和网关处于同一个二层广播域，AP 在无线侧和以太网侧之间做二层桥接。`S` 是笔记本无线接口的 MAC 地址，`B` 是这个 BSS 的 BSSID，`G` 是网关有线接口的 MAC 地址。

```
STA (S)  )))  802.11  (((  AP (B) --- Ethernet LAN --- Gateway (G)
```

### 四个地址字段如何解释

无线一跳的发送和接收地址分别是 TA（Transmitter Address）和 RA（Receiver Address）。所承载数据在二层网络中的源和目的地址分别是 SA（Source Address）和 DA（Destination Address）。在常见的数据帧格式中，`Addr 1` 是 RA，`Addr 2` 是 TA。下表给出非 Mesh、帧体未使用 A-MSDU 聚合时的地址映射。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Cisco 的地址映射表](https://community.cisco.com/legacyfs/online/attachments/discussion/hucaby-d.-ccna-wireless-640-722-official-cert-guide-2014.pdf#page=160)

| To DS | From DS | 常见场景 | Addr 1（RA） | Addr 2（TA） | Addr 3 | Addr 4 |
| --- | --- | --- | --- | --- | --- | --- |
| `0` | `0` | 站点直接交换数据，例如独立基本服务集（IBSS）内通信 | DA | SA | BSSID | — |
| `1` | `0` | STA 向 AP 发送，数据进入 DS | BSSID | SA | DA | — |
| `0` | `1` | AP 向 STA 发送，数据来自 DS | DA | BSSID | SA | — |
| `1` | `1` | 两个无线桥接设备之间转发 | RA | TA | DA | SA |

### 一个 IPv4 数据报如何经过 AP

假设笔记本要向远端 IP 地址发送数据报，路由选中的下一跳是网关，且笔记本已通过 [ARP](06-arp.md) 得到 `G`。笔记本把数据的二层目的地址 `G` 放进 `Addr 3`，把当前无线接收方 `B` 放进 `Addr 1`。

在这个例子中，无线帧体里的 [LLC/SNAP 首部](05-ieee-802-2-llc.md#snap-首部格式)共 8 字节，最后两个字节 `08 00` 标识 IPv4。AP 取出 IPv4 数据报，用 `G` 和 `S` 构造 Ethernet II 帧，把 `08 00` 写入以太网首部的 EtherType 字段。数据报在 AP 的这次二层转发中保持原样。[RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html) · [RFC 894](https://www.rfc-editor.org/rfc/rfc894.html)

```
STA -> AP       [A1=B][A2=S][A3=G][aa aa 03 00 00 00 08 00][IPv4]
AP  -> Gateway  [DA=G][SA=S][08 00][IPv4]
```

图中只列出与转发相关的字段，802.11 帧体按明文布局表示。返回方向上，AP 从有线侧收到网关发出的以太网帧，再以 `From DS=1`、`To DS=0` 发给笔记本。此时 `Addr 1=S`，表示无线接收方和二层目的地址，`Addr 2=B`，表示无线发送方，`Addr 3=G`，保留原来的二层源地址。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [Ethernet II 封装](03-ieee-802-3-ethernet.md#length-type-与-ethernet-ii)

## 站点如何共享无线信道

站点用载波侦听多路访问与碰撞避免（CSMA/CA）竞争信道。**物理载波侦听**由 PHY 通过空闲信道评估（CCA）报告信道是否忙碌。**虚拟载波侦听**由 MAC 根据收到的帧中通告的时长维护网络分配向量（NAV）。在基本的竞争流程中，只有 PHY 报告空闲且 NAV 计时为零，站点才把介质视为空闲。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [RFC 8325 第 6.1 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.1)

以下是一次采用普通确认策略的单播交换，以分布式协调功能（DCF）下需要退避的情况为例。[RFC 8325 第 6.1 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.1)

```
time ------------------------------------------------------------>
          | DIFS | backoff slots | DATA (STA -> AP) | SIFS | ACK |
                                                           AP -> STA
```

1. **等待和退避。** 站点从竞争窗口内随机选取退避槽数。介质持续空闲一个 DIFS（DCF 帧间间隔）后，站点随空闲时隙递减计数。介质变忙时冻结计数，重新满足空闲条件后从剩余槽数继续。计数到零时发帧。
2. **确认。** AP 正确收到这帧后，等一个 SIFS（短帧间间隔）就回送 ACK。SIFS 比 DIFS 短，ACK 可以先于其他站点的新一轮竞争发出。这里的 ACK 只确认笔记本到 AP 的无线一跳。
3. **超时与重传。** 两个站点可能同时退避到零，发送的帧也可能受干扰。发送方等不到 ACK 时，可以在重试上限内增大竞争窗口，再退避并重传。如果丢失的是 ACK，接收方仍可根据序列号等信息识别重传副本。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [RFC 8325 第 6.1 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.1)

无线接收地址为组地址的普通广播和组播帧通常没有逐帧 ACK。比较同一个 ARP 广播在两个方向上的地址即可看出这一点。STA 向 AP 发送时，`DA` 是广播地址，`RA` 仍是 AP 的单播地址，AP 可以回 ACK。AP 向无线侧广播时，`RA` 才是广播地址。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [ARP](06-arp.md)

### 隐藏节点与 RTS/CTS

两个终端都能与 AP 通信，却可能侦听不到彼此。它们各自判断信道空闲时，发出的帧可能在 AP 处相互干扰。启用 RTS/CTS 时，发送方先竞争信道，再向 AP 发 RTS（Request to Send），AP 回 CTS（Clear to Send）。另一个终端即使没听到 RTS，也能在收到 AP 的 CTS 后按通告的时长更新 NAV，推迟发帧。RTS 和 CTS 会额外占用信道时间，因此这是一种可选的交换方式。[Cisco 的 RTS/CTS 说明](https://www.cisco.com/c/en/us/support/docs/wireless-mobility/80211/200527-Fundamentals-of-802-11-Wireless-Sniffing.html) · [IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/)

### QoS 与帧聚合

**EDCA（增强型分布式信道接入）**把流量分到语音、视频、尽力而为和后台四种访问类别。各类别可以使用不同的帧间间隔（AIFS）和竞争窗口。较短的 AIFS 或较小的竞争窗口能提高先取得发送机会的概率。[RFC 8325 第 6.2 节](https://www.rfc-editor.org/rfc/rfc8325.html#section-6.2)

**A-MPDU 聚合**把多个 MAC 帧放到一次物理层传输中，以分摊信道竞争和物理层首部的开销。各 MAC 帧保留各自的首部和 FCS。接收方可以用一帧 Block Ack 的位图指明哪些帧已收到，发送方据此重传未获确认的帧。[IEEE Std 802.11-2024](https://standards.ieee.org/ieee/802.11/10548/) · [TI 的聚合与块确认说明](https://www.ti.com/lit/ug/swru616b/swru616b.pdf#page=6)

## 数据收发前如何接入网络

终端先扫描发现 BSS。被动扫描接收 AP 定期发出的 Beacon，主动扫描发送 Probe Request 并等待 Probe Response。选定 BSS 后，终端与 AP 交换 Authentication 帧，再发送 Association Request。关联请求携带终端能力，AP 接受时在 Association Response 中返回 AID，用于在该 BSS 内标识这个关联。[Cisco 的 802.11 管理帧说明](https://www.cisco.com/c/en/us/support/docs/wireless-mobility/80211/200527-Fundamentals-of-802-11-Wireless-Sniffing.html)

802.11 认证、关联和数据保护各有自己的步骤。首次接入 WPA2-Personal 网络时，终端通常先完成 Open System 认证与关联，随后通过基于预共享密钥的四次握手建立数据保护所需的密钥。WPA3-Personal 则在关联前完成 SAE 认证，关联后仍进行四次握手。采用企业模式时，关联后可以通过 802.1X 和 EAP 完成接入认证，再建立数据保护所需的密钥。[Cisco 的 WPA3 认证流程](https://www.ciscopress.com/articles/article.asp?p=3145772&seqNum=2) · [RFC 3748](https://www.rfc-editor.org/rfc/rfc3748.html) · [IEEE 802.1X](13-ieee-802-1x.md)
