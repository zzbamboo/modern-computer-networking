---
description: TCP/IP 协议族按各层提供的通信服务组织协议。应用层协议可以使用 TCP 或 UDP 传输数据，IP 负责跨网络交付数据报，以太网等链路层协议负责在相邻节点间传送帧。
---

# TCP/IP协议族结构和协议

## TCP/IP 分层与协议依赖

本书**通常采用 OSI 七层模型的层次编号，同时使用 TCP/IP 协议体系讨论实际通信**。层名使用中英文标注，例如 L1 物理层（Physical Layer）和 L2 数据链路层（Data Link Layer）。

TCP/IP 应用可以直接使用传输层服务，会话管理和数据表示可以由应用协议或应用库实现。[OSI 和 TCP/IP 分层模型](01-network-models-and-encapsulation.md) · [RFC 1122 第 1.1.3 节](https://www.rfc-editor.org/rfc/rfc1122.html#section-1.1.3)

图中协议按层从上到下排列，箭头指向下方的承载协议或技术。链路层内用分组框标出 LLC（逻辑链路控制）和 MAC（介质访问控制）子层。

<div class="tcp-ip-protocol-diagram">

```mermaid
---
config:
  flowchart:
    minNodeWidth: 16
    wrappingWidth: 152
    nodeSpacing: 16
    rankSpacing: 6
    padding: 5
---
flowchart TB
    accTitle: TCP/IP 分层与协议承载关系
    accDescr: 按 OSI 层号排列。每条箭头指向下方的承载协议或技术。
    subgraph l7["L7 应用层（Application Layer）"]
        clear["明文 HTTP/1.1、HTTP/2<br/>SSH"]
        https["HTTPS<br/>HTTP/1.1、HTTP/2"]
        log["Syslog"]
        dns["传统 DNS"]
        datagram["DHCP、NTP、SNMP<br/>TFTP、IKE"]
        h3["HTTPS<br/>HTTP/3"]
        tls["TLS"]
        https & log --> tls
    end
    subgraph l4["L4 传输层（Transport Layer）"]
        tcp["TCP"]
        udp["UDP"]
        quic["QUIC<br/>集成 TLS 1.3 握手"] --> udp
    end
    subgraph l3["L3 网络层（Network Layer）"]
        ipv4control["ICMPv4、IGMP<br/>OSPFv2"]
        native["PIM、VRRP、RSVP-TE<br/>GRE、IP-in-IP<br/>IPsec（AH、原生 ESP）"]
        ospf3["OSPFv3、SRv6"]
        ndp["NDP、MLD"] --> icmp6["ICMPv6"]
        isis["IS-IS"]
        ip["IPv4 / IPv6"]
        ipv4control -->|IPv4| ip
        native --> ip
        ospf3 & icmp6 -->|IPv6| ip
    end
    subgraph labels["标签转发（L2.5）"]
        sr["SR-MPLS"] --> mpls["MPLS"]
    end
    subgraph l2["L2 数据链路层（Data Link Layer）"]
        ppp["PPP"] --> pppoe["PPPoE"]
        qinq["QinQ"] --> vlan["VLAN（802.1Q）"]
        ethcontrol["ARP、LACP<br/>LLDP、MACsec"]
        stp["STP"]
        access["IEEE 802.1X<br/>EAPOL"]
        subgraph llcsublayer["LLC 子层"]
            llc["IEEE 802.2 LLC"]
            snap["LLC/SNAP"]
        end
        subgraph mac["MAC 子层"]
            ethernet["IEEE 802.3 MAC"]
            wifi["IEEE 802.11 MAC"]
        end
        pppoe & vlan & ethcontrol & llc --> ethernet
        stp --> llc
        access --> ethernet & snap
        snap --> ethernet & wifi
    end
    subgraph l1["L1 物理层（Physical Layer）"]
        ethphy["IEEE 802.3 PHY"]
        wifiphy["IEEE 802.11 PHY"]
        serial["RS-232"]
    end
    %% 不可见连线用于对齐跨层分组。
    l7 ~~~ l4 ~~~ l3 ~~~ labels ~~~ l2
    clear & tls & dns --> tcp
    h3 --> quic
    dns & log & datagram --> udp
    tcp & udp --> ip
    isis --> llc
    ip --> ethernet & snap & ppp
    ip -->|经标签转发时| mpls --> ethernet
    ethernet --> ethphy
    wifi --> wifiphy
    ppp --> serial
```

</div>

图中的几条路径对应不同的封装。Ethernet II 帧用以太网首部里的 EtherType 标识 IPv6。采用 [LLC/SNAP](04-data-link-layer/05-ieee-802-2-llc.md#snap-首部格式) 封装时，同一个 EtherType 位于 SNAP 首部。STP 则直接用 LLC 的服务访问点标识协议，省去 SNAP 首部。[RFC 2464](https://www.rfc-editor.org/rfc/rfc2464.html) · [RFC 9542 第 3 节](https://www.rfc-editor.org/rfc/rfc9542.html#section-3)

## L1 物理层（Physical Layer）

物理层规定如何把比特转换成介质上的信号，以及接收端如何从信号恢复比特。[物理层详解](03-physical-layer.md)

| 标准或技术 | 作用 |
| --- | --- |
| IEEE 802.3 PHY | 规定有线以太网的物理传输方式，例如 1000BASE-T 使用双绞线，1000BASE-SX 使用多模光纤。 |
| IEEE 802.11 PHY | 规定无线局域网的射频信道、调制和编码方式。 |
| RS-232 | 规定点对点串行接口的信号电平与接口信号，可用于设备控制台，也可提供 PPP 所用的串行链路。[RFC 1662](https://www.rfc-editor.org/rfc/rfc1662.html#section-2) |
| DSL | 利用电话铜双绞线提供宽带接入，例如 ADSL。 |
| PON | 利用无源光分路器，让多个用户共享运营商侧的光纤接入线路。 |
| SONET / SDH | 规定同步光传送的线路速率、帧结构和复用方式。 |

## L2 数据链路层（Data Link Layer）

[数据链路层](04-data-link-layer/01-data-link-layer-fundamentals.md)按链路规则交付帧。[二层交换机](04-data-link-layer/02-layer-2-switching.md)根据目的 MAC 地址选择出站端口。用于虚拟二层网络的隧道还可借助外层 IP 网络传送帧。

| 协议或技术 | 作用与承载 |
| --- | --- |
| [IEEE 802.3 Ethernet](04-data-link-layer/03-ieee-802-3-ethernet.md) | 定义以太网的帧格式、MAC 寻址和帧校验。 |
| [IEEE 802.11 WLAN](04-data-link-layer/04-ieee-802-11-wlan.md) | 定义无线局域网的 MAC 帧和无线信道访问方式。 |
| [IEEE 802.2 LLC](04-data-link-layer/05-ieee-802-2-llc.md) | 在 MAC 子层之上通过服务访问点区分协议，也可用 SNAP 扩展携带 EtherType。 |
| [ARP](04-data-link-layer/06-arp.md) | 在本地链路上查询 IPv4 下一跳的 MAC 地址。Ethernet II 帧用 EtherType `0x0806` 标识 ARP。[RFC 826](https://www.rfc-editor.org/rfc/rfc826.html) |
| [PPP](04-data-link-layer/07-ppp.md) | 在点对点链路上协商链路参数，并封装 IP 等网络层报文。 |
| [PPPoE](04-data-link-layer/08-pppoe.md) | 在以太网上发现接入端并建立 PPP 会话，通过以太网帧承载 PPP，常用于宽带接入。[RFC 2516](https://www.rfc-editor.org/rfc/rfc2516.html) |
| [IEEE 802.1Q VLAN](04-data-link-layer/09-ieee-802-1q-vlan.md) | 通过 IEEE 802.1Q 标签标识以太网帧所属的逻辑局域网。 |
| [QinQ](04-data-link-layer/09-ieee-802-1q-vlan.md#qinq-与运营商桥接) | 在客户 VLAN 标签外再加一层服务商标签，以区分不同客户的流量。 |
| [STP、RSTP 与 MSTP](04-data-link-layer/10-stp.md) | 在有冗余链路的交换网络中选出无环的转发拓扑。 |
| [IEEE 802.1AX LACP](04-data-link-layer/11-ieee-802-1ax-lacp.md) | 协商哪些物理链路可以组成一条逻辑链路。 |
| [IEEE 802.1AB LLDP](04-data-link-layer/12-ieee-802-1ab-lldp.md) | 向直连邻居通告设备、端口和能力信息。 |
| [IEEE 802.1X](04-data-link-layer/13-ieee-802-1x.md) | 通过 EAPOL 交换接入认证消息，并根据认证结果控制端口是否放行流量。 |
| [IEEE 802.1AE MACsec](04-data-link-layer/14-ieee-802-1ae-macsec.md) | 为链路上的以太网帧提供完整性保护和可选加密。 |
| [L2TP](04-data-link-layer/15-l2tp.md) | L2TPv2 通过 UDP/IP 传送 PPP。L2TPv3 可通过 UDP/IP 或直接通过 IP 传送以太网等二层载荷。[RFC 2661](https://www.rfc-editor.org/rfc/rfc2661.html#section-8) · [RFC 3931](https://www.rfc-editor.org/rfc/rfc3931.html#section-4.1) |
| [VXLAN](04-data-link-layer/16-vxlan.md) | 通过 UDP/IP 传送以太网帧，构建虚拟二层网络。[RFC 7348](https://www.rfc-editor.org/rfc/rfc7348.html) |
| [Geneve](04-data-link-layer/17-geneve.md) | 通过 UDP/IP 传送以太网帧等载荷，可附带虚拟网络元数据。[RFC 8926](https://www.rfc-editor.org/rfc/rfc8926.html) |

## L3 网络层（Network Layer）

网络层负责跨网络寻址和转发。路由、组播管理、故障检测和网络隧道等协议为转发提供控制或扩展能力。

| 协议或技术 | 作用与承载 |
| --- | --- |
| [IPv4](05-network-layer/03-ipv4.md) | 使用 32 位地址，让路由器把数据报逐跳转发到目的网络。 |
| [IPv6](05-network-layer/04-ipv6.md) | 使用 128 位地址，并通过扩展首部承载可选的网络层功能。 |
| [ICMPv4 / ICMPv6](05-network-layer/05-icmp.md) | 分别由 IPv4 和 IPv6 承载，报告目的不可达等错误，也提供回显请求和应答。 |
| [NDP](05-network-layer/06-ndp.md) | 通过 ICMPv6 发现邻居和路由器，并解析 IPv6 下一跳的链路层地址。[RFC 4861](https://www.rfc-editor.org/rfc/rfc4861.html#section-3) |
| [IGMP](05-network-layer/16-igmp.md) | 直接通过 IPv4 通告组播成员关系，让本地链路上的路由器知道哪些组有接收者。 |
| [MLD](05-network-layer/17-mld.md) | 通过 ICMPv6 通告组播监听情况，让路由器发现直连链路上的 IPv6 组播接收者。 |
| [OSPF](05-network-layer/10-ospf.md) | 交换链路状态，在自治系统内计算路由。OSPFv2 由 IPv4 承载，OSPFv3 通常由 IPv6 承载。[RFC 2328](https://www.rfc-editor.org/rfc/rfc2328.html) · [RFC 5340](https://www.rfc-editor.org/rfc/rfc5340.html) · [RFC 7949](https://datatracker.ietf.org/doc/html/rfc7949) |
| [IS-IS](05-network-layer/11-is-is.md) | 交换链路状态，在自治系统内计算路由，协议报文由链路层直接承载。[RFC 1195](https://www.rfc-editor.org/rfc/rfc1195.html) |
| [BGP](05-network-layer/12-bgp.md) | 通过 TCP 交换网络可达性和路径属性，主要用于自治系统间交换路由。[RFC 4271](https://www.rfc-editor.org/rfc/rfc4271.html) |
| [PIM](05-network-layer/18-pim.md) | 通过 IP 在路由器间交换控制报文，建立组播分发树。 |
| [VRRP](05-network-layer/13-vrrp.md) | 通过 IP 通告选出负责转发的路由器，切换后接任者继续使用同一虚拟 IP 和虚拟 MAC 地址。[RFC 9568](https://www.rfc-editor.org/rfc/rfc9568.html) |
| [BFD](05-network-layer/14-bfd.md) | 快速检测双向转发路径故障，在 IP 网络中通常通过 UDP 发送控制报文。[RFC 5880](https://www.rfc-editor.org/rfc/rfc5880.html) · [RFC 5881](https://www.rfc-editor.org/rfc/rfc5881.html#section-4) |
| [IPsec](05-network-layer/22-ipsec.md) | 使用 AH 或 ESP 在 IP 层保护流量。ESP 在 NAT 穿越场景中可封装在 UDP 内。[RFC 4301](https://www.rfc-editor.org/rfc/rfc4301.html) · [RFC 3948](https://www.rfc-editor.org/rfc/rfc3948.html) |
| [GRE](05-network-layer/21-gre.md) | 在外层 IP 报文内封装多种协议的载荷，建立通用隧道。 |
| [IP-in-IP](05-network-layer/20-ip-in-ip.md) | 把内层 IP 报文封装进外层 IP 报文，例如 IPv4 封装在 IPv4 中或 IPv6 封装在 IPv6 中。[RFC 2003](https://www.rfc-editor.org/rfc/rfc2003.html) · [RFC 2473](https://www.rfc-editor.org/rfc/rfc2473.html) |
| [WireGuard](05-network-layer/23-wireguard.md) | 将加密的内层 IP 报文通过 UDP/IP 传送，建立三层 VPN。[WireGuard 协议](https://www.wireguard.com/protocol/) |
| [MPLS](05-network-layer/24-mpls.md) | 按标签转发报文。转发 IP 流量时，标签栈位于链路层首部与 IP 首部之间，常称 L2.5。[RFC 3032](https://www.rfc-editor.org/rfc/rfc3032.html#section-2.1) |
| [LDP](05-network-layer/25-ldp.md) | 通过 UDP 发现邻居，通过 TCP 会话分发 MPLS 标签绑定。[RFC 5036](https://www.rfc-editor.org/rfc/rfc5036.html#section-2.5) |
| [RSVP-TE](05-network-layer/26-rsvp-te.md) | 通过 IP 传送信令，建立可预留资源的 MPLS 流量工程路径。[RFC 3209](https://www.rfc-editor.org/rfc/rfc3209.html) |
| [SR-MPLS](05-network-layer/28-sr-mpls.md) | 用 MPLS 标签栈编码有序的路径段，引导报文经过指定路径。[RFC 8660](https://www.rfc-editor.org/rfc/rfc8660.html) |
| [SRv6](05-network-layer/29-srv6.md) | 用 IPv6 地址表示路径段，可用段路由首部携带一系列路径段。 |
| [EVPN](05-network-layer/32-evpn.md) | 用 BGP 分发 MAC 地址等可达信息，为使用 MPLS 或 VXLAN 等转发封装的以太网 VPN 提供控制平面。[RFC 7432](https://www.rfc-editor.org/rfc/rfc7432.html) · [RFC 8365](https://www.rfc-editor.org/rfc/rfc8365.html) |

## L4 传输层（Transport Layer）

传输层为端系统上的应用提供端到端传输。TCP 和 UDP 都由 IP 承载，QUIC 在 UDP 上提供传输服务。

在 OSI 协议体系中，X.224 提供面向连接的传输服务，供 X.225 会话协议使用。[ITU-T X.224](https://www.itu.int/rec/T-REC-X.224/en) · [ITU-T X.225 第 5.3 节](https://www.itu.int/rec/dologin_pub.asp?id=T-REC-X.225-199511-I%21%21PDF-E&lang=e&type=items#page=19)

| 协议 | 作用与承载 |
| --- | --- |
| [TCP](06-transport-layer/01-tcp.md) | 在 IP 之上提供面向连接、可靠且有序的字节流。 |
| [UDP](06-transport-layer/02-udp.md) | 在 IP 之上以无连接方式传送独立的数据报。 |
| [QUIC](06-transport-layer/03-quic.md) | 在 UDP 之上提供多路复用的可靠流，集成 TLS 1.3 握手并用协商出的密钥保护数据包，为 HTTP/3 提供传输服务。[RFC 9000](https://www.rfc-editor.org/rfc/rfc9000.html) · [RFC 9001](https://www.rfc-editor.org/rfc/rfc9001.html#section-4) |

## L5 会话层（Session Layer）

会话层建立和释放会话，管理通信双方的对话，并可设置同步点以便恢复。X.225 定义面向连接的 OSI 会话协议，为表示层提供这些服务。[ITU-T X.225](https://www.itu.int/rec/T-REC-X.225/en)

## L6 表示层（Presentation Layer）

表示层让通信双方按一致的规则解释数据。X.226 定义面向连接的 OSI 表示协议，在会话服务之上协商表示上下文，为抽象语法选定传输语法。[ITU-T X.226](https://www.itu.int/rec/T-REC-X.226/en)

## L7 应用层（Application Layer）

应用层协议定义应用交换的消息及处理这些消息的规则。

在 OSI 协议体系中，X.227 定义面向连接的关联控制协议（ACSE），通过表示服务建立或释放应用关联。[ITU-T X.227 第 6 节](https://www.itu.int/rec/dologin_pub.asp?id=T-REC-X.227-199504-I%21%21PDF-E&lang=e&type=items#page=14)

| 协议或技术 | 作用与承载 |
| --- | --- |
| [DNS](07-application-layer/01-dns.md) | 查询域名的 IP 地址等记录，传统 DNS 使用 UDP 或 TCP。 |
| [DHCP](07-application-layer/02-dhcp.md) | 通过 UDP 为主机分配 IP 地址，或提供 DNS 服务器等网络配置。[RFC 2131](https://www.rfc-editor.org/rfc/rfc2131.html) · [RFC 9915](https://www.rfc-editor.org/rfc/rfc9915.html) |
| [HTTP](07-application-layer/03-http.md) | 定义客户端请求和服务器响应的语义，用于获取资源或调用 Web API。 |
| [HTTPS](07-application-layer/04-https.md) | 使用 TLS 保护 HTTP 通信。HTTP/1.1 和 HTTP/2 的常见路径是 TLS/TCP，HTTP/3 使用集成 TLS 握手的 QUIC。[RFC 9114 第 2 节](https://www.rfc-editor.org/rfc/rfc9114.html#section-2) |
| [TLS](07-application-layer/05-tls.md) | 为应用提供对端认证、加密和完整性保护。在 TCP 上使用 TLS 记录层，也可为 QUIC 提供握手和密钥协商。[RFC 8446](https://www.rfc-editor.org/rfc/rfc8446.html) · [RFC 9001](https://www.rfc-editor.org/rfc/rfc9001.html) |
| [SSH](07-application-layer/06-ssh.md) | 通常通过 TCP 提供安全的远程登录、命令执行和端口转发。 |
| [NTP](07-application-layer/07-ntp.md) | 通常通过 UDP 同步网络设备的时钟。 |
| [SNMP](07-application-layer/08-snmp.md) | 查询和管理网络设备，并接收设备通知，常用 UDP 传输。[RFC 3417](https://www.rfc-editor.org/rfc/rfc3417.html#section-3) |
| [Syslog](07-application-layer/09-syslog.md) | 定义系统日志的消息格式，可通过 UDP 或 TLS 将日志发往远程收集器。[RFC 5424](https://www.rfc-editor.org/rfc/rfc5424.html) · [RFC 5425](https://www.rfc-editor.org/rfc/rfc5425.html) · [RFC 5426](https://www.rfc-editor.org/rfc/rfc5426.html) |
| [TFTP](07-application-layer/10-tftp.md) | 通过 UDP 读写文件，常用于网络启动和设备部署。 |
| [IKE](07-application-layer/11-ike.md) | 为 IPsec 进行对端认证并协商安全关联，通常使用 UDP 交换控制报文。[RFC 7296](https://www.rfc-editor.org/rfc/rfc7296.html) |

<style scoped>
:global(.VPDoc .content:has(.tcp-ip-protocol-diagram)) {
  container-type: inline-size;
}

.tcp-ip-protocol-diagram {
  width: min(100cqw, 59rem);
  margin-inline: calc((100% - min(100cqw, 59rem)) / 2);
}

.tcp-ip-protocol-diagram :deep(.mermaid-diagram > svg) {
  min-width: 49rem;
}
</style>
