# L2 数据链路层（Data Link Layer）

数据链路层（L2）负责在一段链路上以帧为单位交付数据。网络层为 IP 数据报选择下一跳，数据链路层按出站链路的规则封装和发送。路由器从入站帧中取出 IP 数据报，再按出站链路重新封装，因此一条 IP 路径可以经过多种链路。[网络分层模型与复用、分解和封装](../01-network-models-and-encapsulation.md)

## IEEE 802 与数据链路层

IEEE 802 为局域网和城域网制定标准，覆盖数据链路层与物理层。以太网（IEEE 802.3）和无线局域网（IEEE 802.11）各有自己的 MAC 和 PHY 规范。在 IEEE 802 的经典参考模型中，数据链路层分为两个子层。[IEEE 802 概述与体系结构](https://standards.ieee.org/ieee/802/10894/) · [IEEE LLC 技术说明](https://standards.ieee.org/wp-content/uploads/import/documents/tutorials/llc.pdf)

- **LLC（逻辑链路控制）** 在 MAC 之上为上层协议提供逻辑链路服务。LLC/SNAP 可以携带上层协议标识。常见的 Ethernet II 封装则直接用以太网首部里的 EtherType 标识上层协议。[RFC 1042](https://www.rfc-editor.org/rfc/rfc1042.html) · [RFC 894](https://www.rfc-editor.org/rfc/rfc894.html)
- **MAC（介质访问控制）** 负责成帧、链路寻址、帧校验和介质访问，并通过物理层收发比特。[IEEE 802.3](https://standards.ieee.org/ieee/802/10422/) · [IEEE 802.11 工作组](https://ieee802.org/11/abt80211.html)

## 本章内容

- **帧与介质访问。** 从[以太网](01-ieee-802-3-ethernet.md)的地址、类型和校验字段入手，再看[无线局域网](02-ieee-802-11-wlan.md)如何组织帧、共享信道。最后对照两种帧，看看接收端如何通过 [IEEE 802.2 LLC](03-ieee-802-2-llc.md) 和可选的 SNAP 首部识别上层协议。
- **地址解析与点到点通信。** ARP 查询本地链路上 IPv4 下一跳的 MAC 地址。IETF 定义的 PPP 在点到点链路上封装上层报文，PPPoE 则在以太网上承载 PPP。[ARP](04-arp.md) · [PPP](05-ppp.md) · [PPPoE](06-pppoe.md)
- **划分局域网。** VLAN 划分二层广播域，QinQ 在客户 VLAN 标签外再加一层标签，以区分不同客户的流量。[VLAN](07-vlan.md) · [QinQ](08-qinq.md)
- **交换网络的运行。** STP 选择无环的转发拓扑，LACP 协商链路聚合，LLDP 通告设备与端口信息。[STP](09-stp.md) · [LACP](10-lacp.md) · [LLDP](11-lldp.md)
- **接入控制与链路保护。** IEEE 802.1X 控制网络端口是否放行流量，MACsec 为以太网帧提供完整性保护和可选加密。[IEEE 802.1X](12-ieee-802-1x.md) · [MACsec](13-macsec.md)
- **跨网络承载二层业务。** L2TP 可以通过隧道传送 PPP 会话。VXLAN 和 Geneve 可以通过 UDP/IP 承载以太网帧，用于构建虚拟二层网络。[L2TP](14-l2tp.md) · [VXLAN](15-vxlan.md) · [Geneve](16-geneve.md)
