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

# 运行 dockerCopilot
./dockerCopilot
