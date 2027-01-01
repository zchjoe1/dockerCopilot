#!/bin/sh
cd "${WORKDIR}" || exit
# 自更新包（GitHub Release 的 dockerCopilot-<arch>.tar.gz）解压后，二进制位于
# ./dist/linux/<arch>/dockerCopilot-new；旧版手工放置的则在 ./dockerCopilot-new。
# 两种布局都兼容，找到就替换主二进制后重启。
NEW_BIN=""
if [ -f "./dockerCopilot-new" ]; then
    NEW_BIN="./dockerCopilot-new"
else
    for cand in ./dist/linux/*/dockerCopilot-new; do
        if [ -f "$cand" ]; then
            NEW_BIN="$cand"
            break
        fi
    done
fi
if [ -n "$NEW_BIN" ]; then
    mv -f "$NEW_BIN" ./dockerCopilot
    chmod +x ./dockerCopilot
fi

# 运行 dockerCopilot：用 exec 替换 sh，使二进制直接成为 PID1，
# 这样 docker stop 的 SIGTERM 能直达 Go 进程并触发 go-zero 优雅停机。
exec ./dockerCopilot
