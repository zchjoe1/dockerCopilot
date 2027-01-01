# 使用固定版本的 Alpine 作为基础镜像
FROM alpine:3.21
LABEL authors="onlyLTY"
WORKDIR /app

ARG TARGETPLATFORM

COPY dc-back/dist/$TARGETPLATFORM/dockerCopilot ./dockerCopilot
COPY dc-back/etc/. ./etc
COPY start.sh ./start.sh

RUN apk add --no-cache tzdata \
    && chmod +x start.sh \
    && chmod +x dockerCopilot

# 设置环境变量
ENV secretKey="" \
    DOCKER_HOST="unix:///var/run/docker.sock" \
    BACKUP_DIR="/data/backups" \
    TZ="Asia/Shanghai"

VOLUME ["/data"]
# 健康检查：用 Alpine 自带 busybox wget 探测未鉴权的 /manager 页面
# （/api/version 需要 JWT，不能作为探针；端口与 etc/dockerCopilot.yaml 一致）。
# start-period 给自更新与首次启动留足余量，避免慢启动被误杀。
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD wget -q -T 3 -O /dev/null http://127.0.0.1:12712/manager || exit 1
# 设置启动命令
CMD ["./start.sh"]