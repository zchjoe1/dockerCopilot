package utiles

import (
	"context"
	"encoding/json"
	"fmt"
	dockerBackend "github.com/docker/docker/api/types/backend"
	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/api/types/image"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
	"github.com/zeromicro/go-zero/core/logx"
	"os"
	"strconv"
	"strings"
)

func RestoreContainer(ctx *svc.ServiceContext, filename string, taskID string) error {
	var backupList []string
	var failed []string
	oldProgress := svc.TaskProgress{
		TaskID:     taskID,
		Percentage: 0,
		Message:    "",
		Name:       "",
		DetailMsg:  "",
		IsDone:     false,
	}
	oldProgress.Name = "恢复容器"
	fullPath, err := ResolveBackupPath(filename, ".json")
	if err != nil {
		logx.Errorf("Failed to resolve backup path: %v", err)
		oldProgress.Message = "非法文件名"
		oldProgress.DetailMsg = err.Error()
		oldProgress.IsDone = true
		ctx.UpdateProgress(taskID, oldProgress)
		return err
	}
	content, err := os.ReadFile(fullPath)
	if err != nil {
		logx.Errorf("Failed to read file: %v", err)
		oldProgress.Percentage = 0
		oldProgress.Message = "读取文件失败或者未找到文件。请确认文件名仅由大小写字母、数字和短横线组成"
		oldProgress.DetailMsg = err.Error()
		oldProgress.IsDone = true
		ctx.UpdateProgress(taskID, oldProgress)
		return err
	}
	var configList []dockerBackend.ContainerCreateConfig
	err = json.Unmarshal(content, &configList)
	if err != nil {
		logx.Errorf("Failed to parse json: %v", err)
		oldProgress.Percentage = 0
		oldProgress.Message = "解析文件失败"
		oldProgress.DetailMsg = err.Error()
		oldProgress.IsDone = true
		ctx.UpdateProgress(taskID, oldProgress)
		return err
	}
	for i, containerInfo := range configList {
		info := "正在恢复第" + strconv.Itoa(i+1) + "个容器"
		oldProgress.Percentage = int(float64(i) / float64(len(configList)) * 100)
		oldProgress.Message = info
		oldProgress.DetailMsg = info
		ctx.UpdateProgress(taskID, oldProgress)
		ctx.DockerClient.NegotiateAPIVersion(context.TODO())
		if err != nil {
			backupList = append(backupList, "出现错误"+err.Error())
			logx.Errorf("Failed to inspect container: %v", err)
			return err
		}
		/* 2026-11-10：与 updatecontainer 同一处修复 —— 恢复备份时拉镜像也要带凭据，
		   否则私有仓镜像（如 zchjoe/nc-bridge）恢复必然失败。 */
		restorePullOpts := image.PullOptions{}
		if a := registryAuthForPull(containerInfo.Config.Image); a != "" {
			restorePullOpts.RegistryAuth = a
		}
		reader, err := ctx.DockerClient.ImagePull(context.TODO(), containerInfo.Config.Image, restorePullOpts)
		if err != nil {
			msg := containerInfo.Config.Image + "拉取镜像出现错误" + err.Error()
			backupList = append(backupList, msg)
			failed = append(failed, msg)
			logx.Errorf("Failed to pull image: %v", err)
			continue
		}
		err = decodePullResp(reader, ctx, taskID)
		_ = reader.Close()
		if err != nil {
			msg := containerInfo.Config.Image + "拉取镜像出现错误" + err.Error()
			backupList = append(backupList, msg)
			failed = append(failed, msg)
			logx.Errorf("Failed to pull image: %v", err)
			continue
		}
		_, err = ctx.DockerClient.ContainerCreate(context.TODO(), containerInfo.Config, containerInfo.HostConfig, containerInfo.NetworkingConfig, nil, containerInfo.Name)
		if err != nil {
			logx.Errorf("Failed to create container: %v", err)
			msg := containerInfo.Name + "恢复失败" + err.Error()
			backupList = append(backupList, msg)
			failed = append(failed, msg)
			continue
		}
		// 创建出来只是 created 状态，不启动等于没恢复。
		if err := ctx.DockerClient.ContainerStart(context.TODO(), containerInfo.Name, container.StartOptions{}); err != nil {
			logx.Errorf("Failed to start restored container %s: %v", containerInfo.Name, err)
			msg := containerInfo.Name + "启动失败" + err.Error()
			backupList = append(backupList, msg)
			failed = append(failed, msg)
			continue
		}
		backupList = append(backupList, containerInfo.Name+"恢复成功")
	}
	oldProgress.Percentage = 100
	oldProgress.DetailMsg = strings.Join(backupList, ",\n")
	if len(failed) > 0 {
		oldProgress.Message = fmt.Sprintf("恢复完成（%d 项失败）", len(failed))
		oldProgress.IsDone = true
		ctx.UpdateProgress(taskID, oldProgress)
		return fmt.Errorf("恢复过程中有 %d 项失败: %s", len(failed), strings.Join(failed, "; "))
	}
	oldProgress.Message = "恢复完成"
	oldProgress.IsDone = true
	ctx.UpdateProgress(taskID, oldProgress)
	return nil
}
