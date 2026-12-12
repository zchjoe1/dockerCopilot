package utiles

// 容器日志 SSE 流：Docker SDK ContainerLogs + text/event-stream。
// 前端日志页用 EventSource 接 /api/container/logs?name=&tail=&follow=1。

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/docker/docker/api/types/container"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
)

// LogLine 是 SSE log 事件的 payload。
type LogLine struct {
	TS     string `json:"ts"`
	At     int64  `json:"at"`
	Stream string `json:"stream"`
	Text   string `json:"text"`
	Seq    int    `json:"seq"`
	Level  string `json:"level"`
}

var ansiRE = regexp.MustCompile(`\x1b\[[0-9;]*[A-Za-z]`)

func cleanLine(s string) string {
	return strings.TrimRight(ansiRE.ReplaceAllString(s, ""), "\r\n")
}

func levelOf(s string) string {
	low := strings.ToLower(s)
	if strings.Contains(low, "error") || strings.Contains(low, "fail") || strings.Contains(low, "fatal") || strings.Contains(low, "panic") || strings.Contains(low, "错误") {
		return "ERROR"
	}
	if strings.Contains(low, "warn") || strings.Contains(low, "警告") || strings.Contains(low, "slow") || strings.Contains(low, "timeout") {
		return "WARN"
	}
	return "INFO"
}

// StreamContainerLogs 把容器日志以 SSE 写入 w，直到客户端断开或 ctx 取消。
// tail<=0 表示全部历史；follow=true 持续跟（Docker 的 logs 自带 tail 回放 + follow）。
// name 可以是容器名或 ID；先解析成 ID（支持 /name 形式）。
func StreamContainerLogs(ctx *svc.ServiceContext, w http.ResponseWriter, reqCtx context.Context, name string, tail int, follow bool) error {
	if ctx == nil || ctx.DockerClient == nil {
		return fmt.Errorf("docker 客户端未就绪")
	}
	// 解析容器名 → ID（兼容带斜杠与 ID 本身）。
	id := strings.TrimPrefix(name, "/")
	containers, err := ctx.DockerClient.ContainerList(reqCtx, container.ListOptions{All: true})
	if err != nil {
		return fmt.Errorf("取容器列表失败: %v", err)
	}
	found := ""
	for _, c := range containers {
		for _, n := range c.Names {
			if strings.TrimPrefix(n, "/") == id || c.ID == id {
				found = c.ID
				break
			}
		}
		if found != "" {
			break
		}
	}
	if found == "" {
		return fmt.Errorf("容器不存在: %s", name)
	}

	tailStr := "all"
	if tail > 0 {
		tailStr = fmt.Sprintf("%d", tail)
	}
	reader, err := ctx.DockerClient.ContainerLogs(reqCtx, found, container.LogsOptions{
		ShowStdout: true, ShowStderr: true, Follow: follow, Tail: tailStr, Timestamps: true,
	})
	if err != nil {
		return fmt.Errorf("读取日志失败: %v", err)
	}
	defer reader.Close()

	flusher, ok := w.(http.Flusher)
	if !ok {
		return fmt.Errorf("不支持流式响应")
	}
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()

	// Docker multiplexed 帧头 8 字节：[STREAM,0,0,0, LEN(4 字节大端)]。
	// TTY 容器没有帧头，按纯文本行处理。用首字节判断：1=stdout 2=stderr 才是帧头。
	br := bufio.NewReader(reader)
	seq := 0
	writeLine := func(raw string) {
		line := cleanLine(raw)
		if line == "" {
			return
		}
		// 去掉开头的时间戳（RFC3339Nano），提取展示时间与正文。
		ts, text := line, ""
		if idx := strings.Index(line, " "); idx > 0 && strings.Contains(line[:idx], "T") {
			ts, text = line[:idx], line[idx+1:]
		} else {
			text = line
			ts = time.Now().UTC().Format(time.RFC3339)
		}
		seq++
		b, _ := json.Marshal(LogLine{TS: ts, At: time.Now().UnixMilli(), Stream: "stdout", Text: text, Seq: seq, Level: levelOf(text)})
		fmt.Fprintf(w, "event: log\ndata: %s\n\n", b)
		flusher.Flush()
	}

	var carry []byte
	buf := make([]byte, 32*1024)
	for {
		n, rerr := br.Read(buf)
		if n > 0 {
			carry = append(carry, buf[:n]...)
			carry = consumeFrames(carry, writeLine, false)
		}
		if rerr == io.EOF {
			// 剩余按无帧头纯文本行输出。
			if len(carry) > 0 {
				consumeFrames(carry, writeLine, true)
			}
			return nil
		}
		if rerr != nil {
			return rerr
		}
		select {
		case <-reqCtx.Done():
			return nil
		default:
		}
	}
}

// consumeFrames 解析 Docker multiplexed 帧；遇到非帧头（TTY）则回退按行切。
func consumeFrames(data []byte, emit func(string), flushRemaining bool) []byte {
	for len(data) >= 8 {
		stream := data[0]
		size := int(data[4])<<24 | int(data[5])<<16 | int(data[6])<<8 | int(data[7])
		if (stream != 1 && stream != 2) || size < 0 || size > len(data)-8 {
			// 非帧头或长度异常：按纯文本行处理（TTY 容器）。
			lines := strings.Split(string(data), "\n")
			for i, l := range lines {
				if i == len(lines)-1 && !flushRemaining {
					return []byte(l)
				}
				emit(l)
			}
			return nil
		}
		payload := data[8 : 8+size]
		for _, line := range strings.Split(string(payload), "\n") {
			if line != "" {
				emit(line)
			}
		}
		data = data[8+size:]
	}
	if flushRemaining && len(data) > 0 {
		emit(string(data))
		return nil
	}
	return data
}

