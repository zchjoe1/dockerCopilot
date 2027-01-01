package utiles

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type tarTestEntry struct {
	name     string
	typeflag byte
	mode     int64
	body     string
	linkname string
}

func makeTarGzForTest(t *testing.T, entries []tarTestEntry) string {
	t.Helper()
	var buf bytes.Buffer
	gzw := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gzw)
	for _, e := range entries {
		size := int64(0)
		if e.typeflag == tar.TypeReg || e.typeflag == tar.TypeRegA {
			size = int64(len(e.body))
		}
		hdr := &tar.Header{
			Name:     e.name,
			Typeflag: e.typeflag,
			Mode:     e.mode,
			Size:     size,
			Linkname: e.linkname,
		}
		if err := tw.WriteHeader(hdr); err != nil {
			t.Fatal(err)
		}
		if size > 0 {
			if _, err := tw.Write([]byte(e.body)); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := tw.Close(); err != nil {
		t.Fatal(err)
	}
	if err := gzw.Close(); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(t.TempDir(), "payload.tar.gz")
	if err := os.WriteFile(p, buf.Bytes(), 0600); err != nil {
		t.Fatal(err)
	}
	return p
}

func assertNoOutsideFiles(t *testing.T, dir string) {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("目标目录外被写入文件: %v", entries)
	}
}

func TestDecompressTarGzValid(t *testing.T) {
	archive := makeTarGzForTest(t, []tarTestEntry{
		{name: "sub/", typeflag: tar.TypeDir, mode: 0700},
		{name: "sub/app", typeflag: tar.TypeReg, mode: 0644, body: "hello"},
	})
	dest := t.TempDir()
	if err := decompressTarGz(archive, dest); err != nil {
		t.Fatalf("正常 tar 解压失败: %v", err)
	}
	got, err := os.ReadFile(filepath.Join(dest, "sub", "app"))
	if err != nil || string(got) != "hello" {
		t.Fatalf("解压内容异常: %q, err=%v", got, err)
	}
	fi, err := os.Stat(filepath.Join(dest, "sub", "app"))
	if err != nil || fi.Mode().Perm() != 0755 {
		t.Fatalf("解压文件权限异常: %v, err=%v", fi, err)
	}
}

func TestDecompressTarGzRejectsTraversal(t *testing.T) {
	outside := t.TempDir()
	absEvil := filepath.Join(outside, "evil")
	tests := []struct {
		name  string
		entry tarTestEntry
	}{
		{"parent traversal", tarTestEntry{name: "../evil", typeflag: tar.TypeReg, body: "pwn"}},
		{"nested traversal", tarTestEntry{name: "sub/../../evil", typeflag: tar.TypeReg, body: "pwn"}},
		{"absolute path", tarTestEntry{name: absEvil, typeflag: tar.TypeReg, body: "pwn"}},
		{"absolute slash", tarTestEntry{name: "/tmp/evil", typeflag: tar.TypeReg, body: "pwn"}},
		{"empty name", tarTestEntry{name: "", typeflag: tar.TypeReg, body: "pwn"}},
		{"dir traversal", tarTestEntry{name: "../evil/", typeflag: tar.TypeDir, mode: 0755}},
		{"symlink", tarTestEntry{name: "link", typeflag: tar.TypeSymlink, linkname: absEvil}},
		{"hardlink", tarTestEntry{name: "hard", typeflag: tar.TypeLink, linkname: "../../etc/passwd"}},
		{"char device", tarTestEntry{name: "dev", typeflag: tar.TypeChar, mode: 0666}},
		{"fifo", tarTestEntry{name: "fifo", typeflag: tar.TypeFifo, mode: 0666}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dest := t.TempDir()
			archive := makeTarGzForTest(t, []tarTestEntry{tc.entry})
			if err := decompressTarGz(archive, dest); err == nil {
				t.Fatalf("应拒绝恶意 tar entry: %+v", tc.entry)
			}
			assertNoOutsideFiles(t, outside)
			entries, err := os.ReadDir(dest)
			if err != nil {
				t.Fatal(err)
			}
			if len(entries) != 0 {
				t.Fatalf("恶意 entry 不应在 dest 内落盘: %v", entries)
			}
		})
	}
}

func TestDecompressTarGzRejectsSymlinkDirectory(t *testing.T) {
	outside := t.TempDir()
	dest := t.TempDir()
	if err := os.Symlink(outside, filepath.Join(dest, "escape")); err != nil {
		t.Fatal(err)
	}
	archive := makeTarGzForTest(t, []tarTestEntry{
		{name: "escape/pwned", typeflag: tar.TypeReg, body: "pwn"},
	})
	if err := decompressTarGz(archive, dest); err == nil {
		t.Fatal("应拒绝经过已有符号链接目录的路径")
	}
	assertNoOutsideFiles(t, outside)
}

func TestIsValidRemoteVersion(t *testing.T) {
	valid := []string{"1.2.3", "v2.0.0-beta.1", "UGREEN_1.0.0", "2026.01.01"}
	for _, v := range valid {
		if !isValidRemoteVersion(v) {
			t.Errorf("合法版本被拒绝: %q", v)
		}
	}
	invalid := []string{"", " ", "1.2.3/../../etc/passwd", "1.0\n<html>", "1.0\x00evil", ".", "..", "1.0?foo=bar", "1.0#x"}
	for _, v := range invalid {
		if isValidRemoteVersion(v) {
			t.Errorf("非法版本被接受: %q", v)
		}
	}
}

func TestFetchVersionFromURLStatusAndBody(t *testing.T) {
	tests := []struct {
		name    string
		status  int
		body    string
		wantErr string
	}{
		{"ok", http.StatusOK, "1.2.3\n", ""},
		{"404", http.StatusNotFound, "<html>not found</html>", "HTTP 404"},
		{"500", http.StatusInternalServerError, "<html>error</html>", "HTTP 500"},
		{"200 html error page", http.StatusOK, "<html>404 not found</html>", "非法远程版本号"},
		{"200 empty", http.StatusOK, "  \n", "非法远程版本号"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = fmt.Fprint(w, tc.body)
			}))
			defer srv.Close()

			got, err := fetchVersionFromURL(srv.URL)
			if tc.wantErr == "" {
				if err != nil || got != strings.TrimSpace(tc.body) {
					t.Fatalf("got=%q err=%v", got, err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("期望错误包含 %q，实际 %v", tc.wantErr, err)
			}
		})
	}
}

func TestUpdateProgramRejectsBadVersionResponse(t *testing.T) {
	tests := []struct {
		name    string
		status  int
		body    string
		wantErr string
	}{
		{"http 500", http.StatusInternalServerError, "<html>error</html>", "HTTP 500"},
		{"200 invalid version", http.StatusOK, "<html>not found</html>", "非法远端版本号"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = fmt.Fprint(w, tc.body)
			}))
			defer srv.Close()
			t.Setenv("githubProxy", srv.URL)

			err := UpdateProgram(nil)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("期望错误包含 %q，实际 %v", tc.wantErr, err)
			}
		})
	}
}
