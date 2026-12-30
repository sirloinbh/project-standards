# 1946. server-ssh always starts Windows' own ssh

`server-ssh.ps1` and `server-ssh.cmd` called plain `ssh`, so PATH decided which program ran. From Git Bash that is Git's ssh, which the server refuses with "Permission denied (publickey)"; the message looks like a missing key.

- Both files now start `%SystemRoot%\System32\OpenSSH\ssh.exe` by its full path.
- When that file is missing, they stop and say so before they look up the server address.
- Why the server refuses Git's ssh was not looked into.

To use it, run `tools\install.ps1` once: it copies the new files into `%LOCALAPPDATA%\sirloinbh-tools`. Way back: rename the `.bak-<time>` files the install makes.
