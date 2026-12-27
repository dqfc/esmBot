module.exports = {
  apps: [
    {
      name: "esmBot",
      script: "dist/app.js",
      autorestart: true,
      exp_backoff_restart_delay: 1000,
      watch: false,
      exec_mode: "fork",
    },
  ],
};
