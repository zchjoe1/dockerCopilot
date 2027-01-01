package utiles

import (
	"context"
	"encoding/json"
	dockerBackend "github.com/docker/docker/api/types/backend"
	"github.com/docker/docker/api/types/network"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
	"github.com/zeromicro/go-zero/core/logx"
	"os"
	"path/filepath"
	"time"
)

func BackupContainer(ctx *svc.ServiceContext) error {
	containerList, err := GetContainerList(ctx)
	if err != nil {
		return err
	}
	var backupList []dockerBackend.ContainerCreateConfig
	for i, v := range containerList {
		containerID := containerList[i].ID
		ctx.DockerClient.NegotiateAPIVersion(context.TODO())
		inspectedContainer, err := ctx.DockerClient.ContainerInspect(context.TODO(), containerID)
		if err != nil {
			logx.Error("获取容器信息失败" + err.Error())
			return err
		}
		var containerName string
		if len(v.Names) > 0 {
			containerName = v.Names[0][1:]
		} else {
			containerName = "get container name error"
			logx.Error("get container name error" + v.ID)
		}
		inspectedContainer.Config.Hostname = ""
		inspectedContainer.Image = inspectedContainer.Config.Image
		config := inspectedContainer.Config
		hostConfig := inspectedContainer.HostConfig
		networkingConfig := &network.NetworkingConfig{
			EndpointsConfig: inspectedContainer.NetworkSettings.Networks,
		}
		createConfig := dockerBackend.ContainerCreateConfig{Config: config, HostConfig: hostConfig, NetworkingConfig: networkingConfig, Name: containerName}
		backupList = append(backupList, createConfig)
	}
	jsonData, err := json.MarshalIndent(backupList, "", "  ")
	if err != nil {
		logx.Error("Error marshalling data:", err)
		return err
	}
	backupDir := os.Getenv("BACKUP_DIR") // 从环境变量中获取备份目录
	if backupDir == "" {
		backupDir = "/data/backups" // 如果环境变量未设置，使用默认值
	}
	_, err = os.Stat(backupDir)
	if os.IsNotExist(err) {
		err = os.MkdirAll(backupDir, 0700)
		if err != nil {
			logx.Error("Error creating backup directory:", err)
			return err
		}
	}
	// 备份含全部容器 Config.Env（可能有密码/token），权限收紧到 0600；
	// 文件名带时分秒，避免当天二次备份覆盖首次；临时文件 + rename 保证原子落盘。
	fileName := "backup-" + time.Now().Format("2006-01-02-15-04-05") + ".json"
	fullPath := filepath.Join(backupDir, fileName)
	tmp, err := os.CreateTemp(backupDir, ".backup-*.tmp")
	if err != nil {
		logx.Error("Error creating temp backup file:", err)
		return err
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)
	if err := tmp.Chmod(0600); err != nil {
		_ = tmp.Close()
		logx.Error("Error setting backup file mode:", err)
		return err
	}
	if _, err := tmp.Write(jsonData); err != nil {
		_ = tmp.Close()
		logx.Error("Error writing to file:", err)
		return err
	}
	if err := tmp.Close(); err != nil {
		logx.Error("Error closing temp backup file:", err)
		return err
	}
	if err := os.Rename(tmpName, fullPath); err != nil {
		logx.Error("Error renaming backup file:", err)
		return err
	}
	return nil
}
