module.exports = {
  apps: [
    {
      name: "suwegi",
      script: "./index.js",
      cwd: "C:/api-bot",
      instances: 1,
      autorestart: true,
      watch: false,
      windowsHide: true,
      error_file: "./logs/err.log",
      out_file: "./logs/out.log"
    },
    {
      name: "saham",
      script: "./run.bat",
      cwd: "D:/py/finance",
      instances: 1,
      autorestart: true,
      watch: false,
      windowsHide: true,
      interpreter: "cmd.exe",
      interpreter_args: "/c",
      error_file: "D:/py/finance/logs/err.log",
      out_file: "D:/py/finance/logs/out.log"
    }
  ]
};