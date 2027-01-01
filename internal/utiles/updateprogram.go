package utiles

import (
	"archive/tar"
	"compress/gzip"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/onlyLTY/dockerCopilot/internal/svc"
	"github.com/zeromicro/go-zero/core/logx"
)

func UpdateProgram(ctx *svc.ServiceContext) error {
	githubProxy := os.Getenv("githubProxy")
	if githubProxy != "" {
		githubProxy = strings.TrimRight(githubProxy, "/") + "/"
	}
	versionURL := githubProxy + "https://raw.githubusercontent.com/onlyLTY/dockerCopilot/UGREEN/version"
	releaseBaseURL := githubProxy + "https://github.com/onlyLTY/dockerCopilot/releases/download"
	logx.Infof("versionURL: %s", versionURL)
	resp, err := (&http.Client{Timeout: 30 * time.Second}).Get(versionURL)
	if err != nil {
		logx.Info("没有获取到最新版本信息:", err)
		return nil
	}
	defer func(Body io.ReadCloser) {
		err := Body.Close()
		if err != nil {
			logx.Error("关闭resp.Body失败:", err)
		}
	}(resp.Body)

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("获取最新版本返回 HTTP %d", resp.StatusCode)
	}

	versionData, err := io.ReadAll(io.LimitReader(resp.Body, 1024))
	logx.Infof("versionData: %s", versionData)
	if err != nil {
		logx.Info("没有获取到最新版本信息:", err)
		return nil
	}

	version := strings.TrimSpace(string(versionData))
	if !isValidRemoteVersion(version) {
		return fmt.Errorf("非法远端版本号: %q", version)
	}
	logx.Info("获取到最新版本：", version)
	// 2. 构造下载链接
	downloadURL := fmt.Sprintf("%s/%s/dockerCopilot-%s.tar.gz", releaseBaseURL, version, runtime.GOARCH)
	logx.Info("下载链接：", downloadURL)
	dest := "dockerCopilot.tar.gz"

	if err := downloadFile(downloadURL, dest); err != nil {
		logx.Error("下载失败:", err)
		return err
	}
	logx.Info("下载成功")

	if err := decompressTarGz(dest, "."); err != nil {
		logx.Info("解压缩失败:", err)
		return err
	}
	logx.Info("解压缩成功")

	return nil
}

func downloadFile(url string, dest string) error {
	client := &http.Client{Timeout: 5 * time.Minute}
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer func(Body io.ReadCloser) {
		err := Body.Close()
		if err != nil {
			logx.Error("关闭resp.Body失败:", err)
		}
	}(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("下载返回 HTTP %d", resp.StatusCode)
	}

	out, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer func(out *os.File) {
		err := out.Close()
		if err != nil {
			logx.Error("关闭out失败:", err)
		}
	}(out)

	// 限制最大 128MB，避免异常响应把磁盘打满
	written, err := io.Copy(out, io.LimitReader(resp.Body, 128<<20))
	if err != nil {
		return err
	}
	if written >= 128<<20 {
		return fmt.Errorf("下载文件超过 128MB 上限，已中止")
	}
	return nil
}

func decompressTarGz(gzFilePath string, dest string) error {
	file, err := os.Open(gzFilePath)
	if err != nil {
		return err
	}
	defer func(file *os.File) {
		err := file.Close()
		if err != nil {
			logx.Error("关闭file失败:", err)
		}
	}(file)

	gzr, err := gzip.NewReader(file)
	if err != nil {
		return err
	}
	defer func(gzr *gzip.Reader) {
		err := gzr.Close()
		if err != nil {
			logx.Error("关闭gzr失败:", err)
		}
	}(gzr)

	destAbs, err := filepath.Abs(dest)
	if err != nil {
		return err
	}

	tarReader := tar.NewReader(gzr)

	for {
		header, err := tarReader.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}

		// 只接受常规文件与目录，拒绝 symlink/hardlink/device 等可逃逸类型
		if header.Typeflag != tar.TypeDir && header.Typeflag != tar.TypeReg && header.Typeflag != tar.TypeRegA {
			return fmt.Errorf("不支持的 tar 类型: %v in %s", header.Typeflag, header.Name)
		}

		target, rel, err := safeTarTarget(destAbs, header.Name)
		if err != nil {
			return err
		}
		if err := checkNoSymlinkComponents(destAbs, rel); err != nil {
			return err
		}
		if fi, err := os.Lstat(target); err == nil && fi.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("tar 目标是符号链接: %s", header.Name)
		}

		switch header.Typeflag {
		case tar.TypeDir:
			if err := os.MkdirAll(target, 0755); err != nil {
				return err
			}
		case tar.TypeReg, tar.TypeRegA:
			if target == destAbs {
				return fmt.Errorf("tar 文件路径非法: %q", header.Name)
			}
			outFile, err := os.OpenFile(target, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0755)
			if err != nil {
				return err
			}
			if _, err := io.Copy(outFile, tarReader); err != nil {
				closeErr := outFile.Close()
				if closeErr != nil {
					return closeErr
				}
				return err
			}
			if err := outFile.Close(); err != nil {
				return err
			}
			if err := os.Chmod(target, 0755); err != nil {
				return err
			}
		}
	}

	return nil
}

// safeTarTarget 将 tar entry 名规范化并限制在 destAbs 内，返回绝对路径与相对路径。
func safeTarTarget(destAbs, name string) (target, rel string, err error) {
	if name == "" || filepath.IsAbs(name) || strings.HasPrefix(name, "/") || strings.HasPrefix(name, "\\") {
		return "", "", fmt.Errorf("非法 tar 路径: %q", name)
	}
	clean := filepath.Clean(name)
	if clean == ".." || strings.HasPrefix(clean, ".."+string(os.PathSeparator)) {
		return "", "", fmt.Errorf("tar 路径越界: %q", name)
	}
	target = filepath.Join(destAbs, clean)
	rel, err = filepath.Rel(destAbs, target)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) || filepath.IsAbs(rel) {
		return "", "", fmt.Errorf("tar 路径越界: %q", name)
	}
	return target, rel, nil
}

// checkNoSymlinkComponents 阻止借助 dest 内预先存在的符号链接跳出目录。
// 只检查 destAbs 之下的相对组件，不触碰 destAbs 自身可能包含的符号链接（如 macOS /var）。
func checkNoSymlinkComponents(destAbs, rel string) error {
	cur := destAbs
	for _, part := range strings.Split(filepath.Dir(rel), string(os.PathSeparator)) {
		if part == "" || part == "." {
			continue
		}
		cur = filepath.Join(cur, part)
		fi, err := os.Lstat(cur)
		if err != nil {
			continue
		}
		if fi.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("tar 路径包含符号链接: %q", cur)
		}
	}
	return nil
}
