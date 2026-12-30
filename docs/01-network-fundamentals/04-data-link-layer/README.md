# L2 数据链路层（Data Link Layer）

数据链路层（L2）负责在一段链路上以帧为单位交付数据。网络层为 IP 数据报选择下一跳，数据链路层按出站链路的规则封装和发送。路由器从入站帧中取出 IP 数据报，再按出站链路重新封装，因此一条 IP 路径可以经过多种链路。[网络分层模型与复用、分解和封装](../01-network-models-and-encapsulation.md)

## IEEE 802 与数据链路层

IEEE 802 为局域网和城域网制定标准，覆盖数据链路层与物理层。以太网（IEEE 802.3）和无线局域网（IEEE 802.11）各有自己的 MAC 和 PHY 规范。在 IEEE 802 的经典参考模型中，数据链路层分为两个子层。[IEEE 802 概述与体系结构](https://standards.ieee.org/ieee/802/10894/) · [IEEE LLC 技术说明](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/llc.pdf)

- **LLC（逻辑链路控制）** 在 MAC 之上为上层协议提供逻辑链路服务。IEEE 曾为 LLC 单独制定 [IEEE 802.2 标准](https://www.ieee802.org/2/)。这项标准于 2010 年撤销，但部分以太网协议和[无线局域网](03-ieee-802-2-llc.md#ieee-802-11-与-llc-snap)仍在使用 LLC。
- **MAC（介质访问控制）** 负责成帧、链路寻址、帧校验和介质访问，并通过物理层收发比特。[IEEE 802.3](https://standards.ieee.org/ieee/802/10422/) · [IEEE 802.11 工作组](https://ieee802.org/11/abt80211.html)

参考模型划分了 LLC 和 MAC 的职责。**以太网帧是否携带 LLC 首部，取决于具体的封装方式。** 例如，采用 Ethernet II 封装 IPv4 数据报时，EtherType 字段之后紧跟 IPv4 首部，中间没有 LLC 首部。[RFC 894](https://www.rfc-editor.org/rfc/rfc894.html)

## Ethernet II、LLC 与 LLC/SNAP

**现代有线以太网以 Ethernet II 封装为主。** 部分协议仍采用 LLC 封装，其中一些还在 LLC 首部之后加上 5 字节的[子网访问协议（SNAP）首部](03-ieee-802-2-llc.md#snap-首部格式)，形成 LLC/SNAP 封装。[RFC 1122 第 2.3.3 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-2.3.3) · [RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html)

现代 IEEE 802.3 标准通过 [Length/Type 字段](01-ieee-802-3-ethernet.md#length-type-与-ethernet-ii)支持 Ethernet II 封装。采用 Ethernet II 时，这个字段填写 EtherType，直接标识后续协议。下图中的两种 LLC 封装则在同一位置填写数据长度（Length），接收端还要继续读取后面的首部才能识别协议。[IEEE EtherType 指南](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/ethertype.pdf)

图中三个以太网帧都不带 VLAN 标签。各行从源 MAC 地址之后的 Length/Type 字段开始，省略帧尾的填充和校验序列。

```text
Ethernet II   | EtherType | IPv4 datagram |
LLC           | Length    | LLC | STP BPDU |
LLC/SNAP      | Length    | LLC | SNAP | CDP message |
```

| 封装方式 | 接收端如何识别图中的协议 | 典型协议 |
| --- | --- | --- |
| [Ethernet II](01-ieee-802-3-ethernet.md#ethernet-ii-的-ethertype-速查表) | EtherType 为 `0x0800`，表示后面是 IPv4 数据报。 | IPv4、IPv6、ARP、LLDP |
| [LLC（不带 SNAP）](03-ieee-802-2-llc.md#stp-与-llc) | LLC 首部中的目的服务访问点（DSAP）`0x42` 标识生成树协议。LLC 首部之后紧跟网桥协议数据单元（BPDU）。 | STP、RSTP、MSTP、IS-IS |
| [LLC/SNAP](03-ieee-802-2-llc.md#llc-snap-协议速查表) | SNAP 首部中的组织唯一标识符 `00 00 0c` 和协议编号 `20 00` 共同标识 Cisco 发现协议（CDP）。 | CDP、VTP、DTP |

## 本章内容

- **帧与介质访问。** 从[以太网](01-ieee-802-3-ethernet.md)的地址、类型和校验字段入手，再看[无线局域网](02-ieee-802-11-wlan.md)如何组织帧、共享信道。最后结合 [IEEE 802.2 LLC](03-ieee-802-2-llc.md) 的首部格式，对照同一份 IPv4 数据报在有线和无线链路上的封装。
- **地址解析与点到点通信。** ARP 查询本地链路上 IPv4 下一跳的 MAC 地址。IETF 定义的 PPP 在点到点链路上封装上层报文，PPPoE 则在以太网上承载 PPP。[ARP](04-arp.md) · [PPP](05-ppp.md) · [PPPoE](06-pppoe.md)
- **划分局域网。** VLAN 划分二层广播域，QinQ 在客户 VLAN 标签外再加一层标签，以区分不同客户的流量。[VLAN](07-vlan.md) · [QinQ](08-qinq.md)
- **交换网络的运行。** STP 选择无环的转发拓扑，LACP 协商链路聚合，LLDP 通告设备与端口信息。[STP](09-stp.md) · [LACP](10-lacp.md) · [LLDP](11-lldp.md)
- **接入控制与链路保护。** IEEE 802.1X 控制网络端口是否放行流量，MACsec 为以太网帧提供完整性保护和可选加密。[IEEE 802.1X](12-ieee-802-1x.md) · [MACsec](13-macsec.md)
- **跨网络承载二层业务。** L2TP 可以通过隧道传送 PPP 会话。VXLAN 和 Geneve 可以通过 UDP/IP 承载以太网帧，用于构建虚拟二层网络。[L2TP](14-l2tp.md) · [VXLAN](15-vxlan.md) · [Geneve](16-geneve.md)
