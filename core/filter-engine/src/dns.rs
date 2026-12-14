use crate::filter::{FilterDecision, FilterEngine};
use simple_dns::rdata::{RData, A};
use simple_dns::{Packet, PacketFlag, RCODE, ResourceRecord};
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;
use tokio::net::UdpSocket;

pub async fn run_dns_server(
    listen_addr: &str,
    upstream_addr: &str,
    engine: Arc<FilterEngine>,
) -> Result<(), String> {
    let socket = Arc::new(
        UdpSocket::bind(listen_addr)
            .await
            .map_err(|e| format!("Failed to bind UDP socket on {listen_addr}: {e}"))?,
    );
    let upstream: SocketAddr = upstream_addr
        .parse()
        .map_err(|e| format!("Invalid upstream DNS {upstream_addr}: {e}"))?;

    println!(
        "[Shomer] Local DNS filter listening on {listen_addr} (upstream: {upstream_addr}, loaded {} domains)",
        engine.blocked_count()
    );

    let mut buf = [0u8; 4096];
    loop {
        let (len, peer) = socket
            .recv_from(&mut buf)
            .await
            .map_err(|e| format!("UDP recv error: {e}"))?;
        let data = buf[..len].to_vec();
        let sock = Arc::clone(&socket);
        let eng = Arc::clone(&engine);

        tokio::spawn(async move {
            if let Some(reply) = handle_query(&data, upstream, &eng).await {
                let _ = sock.send_to(&reply, peer).await;
            }
        });
    }
}

async fn handle_query(
    raw: &[u8],
    upstream: SocketAddr,
    engine: &FilterEngine,
) -> Option<Vec<u8>> {
    let packet = Packet::parse(raw).ok()?;
    let question = packet.questions.first()?;
    let qname = question.qname.to_string();

    match engine.evaluate(&qname) {
        FilterDecision::Allow => forward_to_upstream(raw, upstream).await,
        FilterDecision::BlockNxDomain => build_nxdomain_reply(&packet),
        FilterDecision::BlockSinkhole => build_ipv4_reply(&packet, Ipv4Addr::UNSPECIFIED),
        FilterDecision::RewriteIpv4(ip) => build_ipv4_reply(&packet, ip),
    }
}

fn build_nxdomain_reply(request: &Packet<'_>) -> Option<Vec<u8>> {
    let mut reply = Packet::new_reply(request.id());
    reply.set_flags(PacketFlag::RECURSION_AVAILABLE | PacketFlag::RECURSION_DESIRED);
    *reply.rcode_mut() = RCODE::NameError;
    for q in &request.questions {
        reply.questions.push(q.clone());
    }
    reply.build_bytes_vec().ok()
}

fn build_ipv4_reply(request: &Packet<'_>, ip: Ipv4Addr) -> Option<Vec<u8>> {
    let mut reply = Packet::new_reply(request.id());
    reply.set_flags(PacketFlag::RECURSION_AVAILABLE | PacketFlag::RECURSION_DESIRED);
    for q in &request.questions {
        reply.questions.push(q.clone());
        let record = ResourceRecord::new(
            q.qname.clone(),
            simple_dns::CLASS::IN,
            60,
            RData::A(A { address: u32::from(ip) }),
        );
        reply.answers.push(record);
    }
    reply.build_bytes_vec().ok()
}

async fn forward_to_upstream(raw: &[u8], upstream: SocketAddr) -> Option<Vec<u8>> {
    let upstream_sock = UdpSocket::bind("0.0.0.0:0").await.ok()?;
    upstream_sock.send_to(raw, upstream).await.ok()?;
    let mut resp_buf = [0u8; 4096];
    let (len, _) = tokio::time::timeout(
        std::time::Duration::from_secs(3),
        upstream_sock.recv_from(&mut resp_buf),
    )
    .await
    .ok()?
    .ok()?;
    Some(resp_buf[..len].to_vec())
}
