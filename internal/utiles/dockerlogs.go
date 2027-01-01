package utiles

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/pkg/stdcopy"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
	"github.com/zeromicro/go-zero/core/logx"
)

// 【本地新增 2027-01-01】容器日志查看：容器列表 + SSE 实时流。
// 复用 Docker SDK 的 ContainerLogs，不拼 shell 命令，避免命令注入。

type logContainerItem struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	State string `json:"state"`
	Image string `json:"image"`
}

func writeLogAPIJSON(w http.ResponseWriter, code int, msg string, data interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"code": code,
		"msg":  msg,
		"data": data,
	})
}

// GET /api/logs/containers —— 列出全部容器（含已停止），供日志页下拉选择。
func LogsContainersHandler(appCtx *svc.ServiceContext, w http.ResponseWriter, r *http.Request) {
	if appCtx == nil || appCtx.DockerClient == nil {
		writeLogAPIJSON(w, 50000, "docker client 未就绪", nil)
		return
	}
	list, err := appCtx.DockerClient.ContainerList(r.Context(), container.ListOptions{All: true})
	if err != nil {
		writeLogAPIJSON(w, 50000, "读取容器列表失败: "+err.Error(), nil)
		return
	}
	items := make([]logContainerItem, 0, len(list))
	for _, c := range list {
		name := ""
		if len(c.Names) > 0 {
			name = strings.TrimPrefix(c.Names[0], "/")
		}
		items = append(items, logContainerItem{
			ID:    c.ID,
			Name:  name,
			State: c.State,
			Image: c.Image,
		})
	}
	writeLogAPIJSON(w, 200, "success", items)
}

type logLine struct {
	Time   string `json:"time,omitempty"`
	Stream string `json:"stream"`
	Line   string `json:"line"`
}

// logSSE 把 Docker 日志流按行拆成 SSE 事件，每行一个 data 帧，即时 flush。
type logSSE struct {
	mu      sync.Mutex
	w       http.ResponseWriter
	flusher http.Flusher
	buf     []byte
}

func (s *logSSE) writeEvent(event string, payload interface{}) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if event != "" {
		if _, err := fmt.Fprintf(s.w, "event: %s\n", event); err != nil {
			return err
		}
	}
	if _, err := fmt.Fprintf(s.w, "data: %s\n\n", b); err != nil {
		return err
	}
	s.flusher.Flush()
	return nil
}

func (s *logSSE) writeComment(text string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, err := fmt.Fprintf(s.w, ": %s\n\n", text); err != nil {
		return err
	}
	s.flusher.Flush()
	return nil
}

func (s *logSSE) Write(p []byte) (int, error) {
	s.mu.Lock()
	s.buf = append(s.buf, p...)
	var lines []string
	for {
		idx := bytes.IndexByte(s.buf, '\n')
		if idx < 0 {
			break
		}
		lines = append(lines, string(bytes.TrimRight(s.buf[:idx], "\r")))
		s.buf = s.buf[idx+1:]
	}
	s.mu.Unlock()

	for _, line := range lines {
		item := logLine{Stream: "stdout", Line: line}
		// Docker Timestamps 前缀形如 2026-01-01T08:00:00.123456789Z <正文>
		if sp := strings.IndexByte(line, ' '); sp > 0 {
			if t, err := time.Parse(time.RFC3339Nano, line[:sp]); err == nil {
				item.Time = t.UTC().Add(8 * time.Hour).Format("15:04:05.000")
				item.Line = line[sp+1:]
			}
		}
		if err := s.writeEvent("log", item); err != nil {
			return 0, err
		}
	}
	return len(p), nil
}

func copyDockerLogs(appCtx *svc.ServiceContext, ctx context.Context, target string, dst *logSSE, reader io.Reader) error {
	// 有 TTY 的容器输出是原始流，没有 8 字节 demux 头，不能走 stdcopy。
	inspect, err := appCtx.DockerClient.ContainerInspect(ctx, target)
	if err == nil && inspect.Config != nil && inspect.Config.Tty {
		_, err = io.Copy(dst, reader)
		return err
	}
	_, err = stdcopy.StdCopy(dst, dst, reader)
	return err
}

// GET /api/logs/stream?container=<name|id>&tail=200&follow=1
func LogsStreamHandler(appCtx *svc.ServiceContext, w http.ResponseWriter, r *http.Request) {
	if appCtx == nil || appCtx.DockerClient == nil {
		writeLogAPIJSON(w, 50000, "docker client 未就绪", nil)
		return
	}
	target := strings.TrimSpace(r.URL.Query().Get("container"))
	if target == "" {
		writeLogAPIJSON(w, 40000, "缺少 container 参数", nil)
		return
	}
	tail := 200
	if v := strings.TrimSpace(r.URL.Query().Get("tail")); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 5000 {
			writeLogAPIJSON(w, 40000, "tail 必须是 1~5000 的整数", nil)
			return
		}
		tail = n
	}
	follow := r.URL.Query().Get("follow") == "1" || strings.EqualFold(r.URL.Query().Get("follow"), "true")
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	// SSE 是长连接，解除 go-zero 可能设置的写超时；客户端断开由 r.Context() 感知。
	_ = http.NewResponseController(w).SetWriteDeadline(time.Time{})
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	opts := container.LogsOptions{
		ShowStdout: true,
		ShowStderr: true,
		Follow:     follow,
		Tail:       strconv.Itoa(tail),
		Timestamps: true,
	}
	reader, err := appCtx.DockerClient.ContainerLogs(r.Context(), target, opts)
	if err != nil {
		// 响应头已可能被写入，用 SSE end 事件带回错误，前端据此提示。
		sse := &logSSE{w: w, flusher: flusher}
		_ = sse.writeEvent("logerror", map[string]string{"msg": "读取日志失败: " + err.Error()})
		_ = sse.writeEvent("end", map[string]string{"reason": "error"})
		return
	}
	defer reader.Close()

	sse := &logSSE{w: w, flusher: flusher}
	if !follow {
		if err := copyDockerLogs(appCtx, r.Context(), target, sse, reader); err != nil {
			logx.Errorf("读取容器日志失败 %s: %v", target, err)
		}
		_ = sse.writeEvent("end", map[string]string{"reason": "done"})
		return
	}

	done := make(chan error, 1)
	go func() {
		done <- copyDockerLogs(appCtx, r.Context(), target, sse, reader)
	}()
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-r.Context().Done():
			_ = reader.Close()
			return
		case err := <-done:
			if err != nil && r.Context().Err() == nil {
				logx.Errorf("跟随容器日志中断 %s: %v", target, err)
			}
			_ = sse.writeEvent("end", map[string]string{"reason": "done"})
			return
		case <-ticker.C:
			if err := sse.writeComment("ping"); err != nil {
				_ = reader.Close()
				return
			}
		}
	}
}
