package utiles

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/onlyLTY/dockerCopilot/internal/config"
	"github.com/zeromicro/go-zero/core/logx"
)

// 远端版本号只允许安全字符集，防止非法内容被拼进下载 URL
var remoteVersionPattern = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)

func isValidRemoteVersion(version string) bool {
	if version == "." || version == ".." {
		return false
	}
	return remoteVersionPattern.MatchString(version)
}

// remoteVersionCache 避免前端每 60s 与各标签页首屏都直连 GitHub 拉版本：
// 成功缓存 5 分钟，失败缓存 1 分钟（失败时不再反复打外网）。
var (
	remoteVersionMu  sync.Mutex
	remoteVersionVal string
	remoteVersionErr error
	remoteVersionAt  time.Time
)

func GetRemoteVersion() (remoteVersion string, err error) {
	remoteVersionMu.Lock()
	ttl := 5 * time.Minute
	if remoteVersionErr != nil {
		ttl = time.Minute
	}
	if !remoteVersionAt.IsZero() && time.Since(remoteVersionAt) < ttl {
		remoteVersion, err = remoteVersionVal, remoteVersionErr
		remoteVersionMu.Unlock()
		return
	}
	remoteVersionMu.Unlock()

	remoteVersion, err = fetchRemoteVersion()
	remoteVersionMu.Lock()
	remoteVersionVal, remoteVersionErr, remoteVersionAt = remoteVersion, err, time.Now()
	remoteVersionMu.Unlock()
	return
}

func fetchRemoteVersion() (remoteVersion string, err error) {
	githubProxy := os.Getenv("githubProxy")
	if githubProxy != "" {
		githubProxy = strings.TrimRight(githubProxy, "/") + "/"
	}
	versionURL := githubProxy + "https://raw.githubusercontent.com/onlyLTY/dockerCopilot/UGREEN/version"
	remoteVersion, err = fetchVersionFromURL(versionURL)
	if err != nil {
		return "0.0.0", err
	}

	localVersion := config.Version
	if strings.Contains(localVersion, "FNOS") {
		logx.Infof("飞牛版本，无需在线更新")
		return localVersion, nil
	}
	if localVersion == remoteVersion {
		logx.Info("版本一致:", localVersion)
		return remoteVersion, nil
	} else {
		logx.Infof("版本不一致! 本地: %s, 远程: %s\n", localVersion, remoteVersion)
		return remoteVersion, nil
	}

}

func fetchVersionFromURL(url string) (string, error) {
	client := &http.Client{
		Transport: &http.Transport{
			Proxy: http.ProxyFromEnvironment,
		},
		Timeout: 2 * time.Second,
	}

	resp, err := client.Get(url)
	if err != nil {
		return "", err
	}
	defer func(Body io.ReadCloser) {
		err := Body.Close()
		if err != nil {
			logx.Error("关闭Body失败:", err)
		}
	}(resp.Body)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("获取远程版本返回 HTTP %d", resp.StatusCode)
	}

	versionData, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}

	version := strings.TrimSpace(string(versionData))
	if !isValidRemoteVersion(version) {
		return "", fmt.Errorf("非法远程版本号: %q", version)
	}
	return version, nil
}
