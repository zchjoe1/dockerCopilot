package utiles

import (
	"strings"
	"testing"
)

func TestCleanLine(t *testing.T) {
	cases := map[string]string{
		"\x1b[31merror\x1b[0m failed\r\n": "error failed",
		"plain text":                     "plain text",
	}
	for in, want := range cases {
		if got := cleanLine(in); got != want {
			t.Errorf("cleanLine(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestLevelOf(t *testing.T) {
	cases := map[string]string{
		"GET /api 200":          "INFO",
		"upstream slow 812ms":   "WARN",
		"panic: something":      "ERROR",
		"error: container gone": "ERROR",
		"警告: timeout":           "WARN",
	}
	for in, want := range cases {
		if got := levelOf(in); got != want {
			t.Errorf("levelOf(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestConsumeFramesMultiplexed(t *testing.T) {
	// Docker 8 字节帧头：[1,0,0,0, 0,0,0,5] + "hello"
	data := []byte{1, 0, 0, 0, 0, 0, 0, 5, 'h', 'e', 'l', 'l', 'o'}
	var lines []string
	carry := consumeFrames(data, func(s string) { lines = append(lines, s) }, true)
	if len(carry) != 0 {
		t.Fatalf("carry = %q, want empty", carry)
	}
	if len(lines) != 1 || lines[0] != "hello" {
		t.Fatalf("lines = %v, want [hello]", lines)
	}
}

func TestConsumeFramesTTYFallback(t *testing.T) {
	// TTY 容器无帧头，按行切；末行未结束（!flush）时保留在 carry。
	data := []byte("line one\nline two")
	var lines []string
	carry := consumeFrames(data, func(s string) { lines = append(lines, s) }, false)
	if len(lines) != 1 || lines[0] != "line one" {
		t.Fatalf("lines = %v, want [line one]", lines)
	}
	if string(carry) != "line two" {
		t.Fatalf("carry = %q, want line two", carry)
	}
}

func TestConsumeFramesSplitAcrossChunks(t *testing.T) {
	frame := []byte{1, 0, 0, 0, 0, 0, 0, 3, 'a', 'b', 'c'}
	var lines []string
	// 第一次只给前半帧（含帧头但数据不足），应留在 carry。
	carry := consumeFrames(frame[:9], func(s string) { lines = append(lines, s) }, false)
	if len(lines) != 0 {
		t.Fatalf("early lines = %v", lines)
	}
	carry = append(carry, frame[9:]...)
	consumeFrames(carry, func(s string) { lines = append(lines, s) }, true)
	if len(lines) != 1 || lines[0] != "abc" {
		t.Fatalf("lines = %v, want [abc]", lines)
	}
}

func TestHistoryRing(t *testing.T) {
	if len(GetFleetHistory()) != 0 {
		t.Fatal("history should start empty")
	}
	for i := 0; i < 5; i++ {
		AppendFleetPoint(FleetPoint{Running: i, CPUAvg: float64(i), MemSum: uint64(i)})
	}
	h := GetFleetHistory()
	if len(h) != 5 {
		t.Fatalf("len = %d, want 5", len(h))
	}
	if h[0].Running != 0 || h[4].Running != 4 {
		t.Fatalf("order wrong: %v", h)
	}
	// 返回的应是副本：改动不影响内部。
	h[0].Running = 99
	if GetFleetHistory()[0].Running != 0 {
		t.Fatal("GetFleetHistory must return a copy")
	}
}

func TestCleanLineTrimsANSIOnly(t *testing.T) {
	if got := cleanLine("  leading  "); got != "  leading  " {
		t.Fatalf("cleanLine should not trim spaces, got %q", got)
	}
	if strings.Contains(cleanLine("\x1b[2Kx"), "\x1b") {
		t.Fatal("ANSI not cleaned")
	}
}
