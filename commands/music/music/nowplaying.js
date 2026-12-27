import MusicCommand from "#cmd-classes/musicCommand.js";
import { progress } from "#utils/soundplayer.js";

class MusicNowPlayingCommand extends MusicCommand {
  async run() {
    this.success = false;
    if (!this.server) return this.getString("guildOnly");
    if (!this.inVoice) return this.getString("sound.noVoiceState");
    if (!this.connection) return this.getString("sound.notInVoice");
    const track = this.queue[0];
    if (!track) return this.getString("sound.notPlaying");
    this.success = true;
    return {
      embeds: [
        {
          color: 0xff0000,
          author: {
            name: this.getString("sound.nowPlaying"),
          },
          fields: [
            {
              name: `ℹ️ ${this.getString("sound.title")}`,
              value: track.title || this.getString("sound.blank"),
            },
            {
              name: `🎤 ${this.getString("sound.artist")}`,
              value: track.author || this.getString("sound.blank"),
            },
            {
              name: `💬 ${this.getString("sound.channel")}`,
              value: this.connection.voiceChannel.name,
            },
            progress(this.connection.player.position, track),
          ],
        },
      ],
    };
  }

  static description = "Shows the currently playing song";
  static aliases = ["nowplaying", "playing", "np", "current"];
}

export default MusicNowPlayingCommand;
