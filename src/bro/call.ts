import { EventEmitter } from "node:events";
import { MediaStreamTrack, RTCPeerConnection, RtpHeader, RtpPacket } from "werift";
import type BroApi from "./api.ts";
import Gateway from "./gateway.ts";
import type { Ready, SignalData, VoiceState } from "./types.ts";

const JOIN_TIMEOUT_MS = 15_000;
export const FRAME_MS = 20;
/** Opus always counts time at 48 kHz, so this is one 20 ms frame. */
const SAMPLES_PER_FRAME = 960;

interface Peer {
  pc: RTCPeerConnection;
  track: MediaStreamTrack;
  /** Of any two, the one whose connId sorts last makes the first offer. */
  offers: boolean;
  /** Signals have to be handled one at a time, in the order they arrive. */
  queue: Promise<void>;
}

interface CallEvents {
  /** The call is over for the bot, and it didn't ask for that. */
  ended: [reason: string];
  error: [error: Error];
}

interface CallOptions {
  url: string;
  token: string;
  api: BroApi;
  channelId: string;
}

/** The bot's side of one call. Has a gateway connection of its own, because Bro app allows one call for each. */
export default class Call extends EventEmitter<CallEvents> {
  readonly channelId: string;
  private api: BroApi;
  private gateway: Gateway;
  private peers = new Map<string, Peer>();
  private iceServers: { urls: string | string[] }[] = [];
  private me = "";
  private left = false;
  private joined: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  private started = performance.now();
  private slot = -1;
  private sequence = 0;

  constructor({ url, token, api, channelId }: CallOptions) {
    super();
    this.api = api;
    this.channelId = channelId;
    this.gateway = new Gateway({ url, token });
    this.gateway.on("event", (t, d) => this.handle(t, d));
    this.gateway.on("auth_failed", () => this.end("The bot's token stopped working"));
  }

  /** Resolves once the bot is in the call. */
  async join() {
    this.iceServers = await this.api.getIceServers();
    this.joined = Promise.withResolvers<void>();
    // Bro app doesn't answer at all if the bot can't join that channel.
    const timer = setTimeout(() => this.joined?.reject(new Error("Couldn't join the call in time")), JOIN_TIMEOUT_MS);
    this.gateway.connect();
    try {
      await this.joined.promise;
    } catch (e) {
      this.leave();
      throw e;
    } finally {
      clearTimeout(timer);
      this.joined = undefined;
    }
  }

  leave() {
    if (this.left) return;
    this.left = true;
    this.gateway.send({ op: "voice_leave" });
    this.gateway.disconnect();
    this.dropPeers();
  }

  /** Sends 20 ms of Opus to everyone in the call. */
  sendFrame(opus: Buffer) {
    // After a pause the timestamps have to jump ahead too, or players wait for audio that never comes.
    const now = Math.round((performance.now() - this.started) / FRAME_MS);
    const resumed = this.slot >= 0 && now - this.slot > 10;
    this.slot = resumed || this.slot < 0 ? now : this.slot + 1;
    const packet = new RtpPacket(
      new RtpHeader({
        marker: resumed,
        payloadType: 96,
        sequenceNumber: this.sequence,
        timestamp: (this.slot * SAMPLES_PER_FRAME) % 2 ** 32,
      }),
      opus,
    ).serialize();
    this.sequence = (this.sequence + 1) % 2 ** 16;
    for (const { pc, track } of this.peers.values()) {
      if (pc.connectionState === "connected") track.writeRtp(packet);
    }
  }

  private handle(t: string, d: any) {
    switch (t) {
      case "ready": {
        // Also happens after a reconnect, when everyone sees the bot as someone new.
        const { connId, voice } = d as Ready;
        this.dropPeers();
        this.me = connId;
        this.gateway.send({ op: "voice_join", channelId: this.channelId, muted: false, deafened: true });
        for (const state of voice) this.meet(state, d.me.id);
        break;
      }
      case "voice_state":
        if (d.connId === this.me) this.joined?.resolve();
        else this.meet(d);
        break;
      case "voice_leave":
        if (d.connId === this.me) this.end("The bot left the call");
        else this.drop(d.connId);
        break;
      case "voice_kicked":
        this.end(d.reason);
        break;
      case "signal": {
        const peer = this.peers.get(d.from) ?? this.connect(d.from);
        this.enqueue(peer, () => this.receive(d.from, peer, d.data));
        break;
      }
    }
  }

  /** `myUserId` is only given for people already there, as one of them can be the bot's own old connection. */
  private meet(state: VoiceState, myUserId?: string) {
    if (state.channelId !== this.channelId || state.connId === this.me || state.userId === myUserId) return;
    if (!this.peers.has(state.connId)) this.connect(state.connId);
  }

  private connect(connId: string) {
    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      // Sends the first offer or answer right away, instead of after hearing back from every server.
      iceGatheringCompletion: "standard",
    });
    const track = new MediaStreamTrack({ kind: "audio" });
    const peer: Peer = { pc, track, offers: this.me > connId, queue: Promise.resolve() };
    this.peers.set(connId, peer);
    pc.addTransceiver(track, { direction: "sendrecv" });
    pc.onIceCandidate.subscribe((candidate) => {
      if (candidate) this.signal(connId, { candidate: candidate.toJSON() });
    });
    pc.connectionStateChange.subscribe((state) => {
      // The one who makes the offers is also the one who tries again.
      if (state !== "failed" || !peer.offers) return;
      pc.restartIce();
      this.enqueue(peer, () => this.offer(connId, peer));
    });
    if (peer.offers) this.enqueue(peer, () => this.offer(connId, peer));
    return peer;
  }

  private enqueue(peer: Peer, job: () => Promise<void>) {
    peer.queue = peer.queue.then(job).catch((e) => {
      if (!this.left && ![...this.peers.values()].includes(peer)) return;
      if (!this.left) this.emit("error", e instanceof Error ? e : new Error(String(e)));
    });
  }

  private signal(connId: string, data: SignalData) {
    this.gateway.send({ op: "signal", to: connId, data });
  }

  private async offer(connId: string, peer: Peer) {
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    this.signal(connId, { description: { type: "offer", sdp: peer.pc.localDescription!.sdp } });
  }

  private async receive(connId: string, { pc, offers }: Peer, { description, candidate }: SignalData) {
    if (candidate) return pc.addIceCandidate(candidate);
    if (!description) return;
    if (description.type === "offer") {
      // Both offered at once. Theirs loses, and their app knows to drop it.
      if (offers && pc.signalingState !== "stable") return;
      await pc.setRemoteDescription(description);
      await pc.setLocalDescription(await pc.createAnswer());
      this.signal(connId, { description: { type: "answer", sdp: pc.localDescription!.sdp } });
    } else if (pc.signalingState === "have-local-offer") {
      await pc.setRemoteDescription(description);
    }
  }

  private drop(connId: string) {
    const peer = this.peers.get(connId);
    this.peers.delete(connId);
    peer?.pc.close().catch(() => {});
  }

  private dropPeers() {
    for (const connId of this.peers.keys()) this.drop(connId);
  }

  private end(reason: string) {
    if (this.left) return;
    this.leave();
    if (this.joined) this.joined.reject(new Error(reason));
    else this.emit("ended", reason);
  }
}
