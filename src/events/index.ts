import authFailed from "./authFailed.ts";
import messageCreate from "./messageCreate.ts";
import ready from "./ready.ts";
import reconnecting from "./reconnecting.ts";
import serverJoin from "./serverJoin.ts";
import serverLeave from "./serverLeave.ts";
import voiceLeave from "./voiceLeave.ts";

export default {
  auth_failed: authFailed,
  message: messageCreate,
  ready,
  reconnecting,
  server_join: serverJoin,
  server_leave: serverLeave,
  voice_leave: voiceLeave,
};
