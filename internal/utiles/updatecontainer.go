package utiles

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/api/types/image"
	"github.com/docker/docker/api/types/network"
	dockerMsgType "github.com/docker/docker/pkg/jsonmessage"
	"github.com/onlyLTY/dockerCopilot/internal/module"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
	"github.com/zeromicro/go-zero/core/logx"
	"io"
	"strings"
	"sync"
	"time"
)

// 同一容器的更新任务互斥：并发点两次「更新」不能同时停/改名/重建同一个容器。
var (
	containerUpdateMu   sync.Mutex
	containerUpdateLock = map[string]*sync.Mutex{}
)

func lockContainerUpdate(id string) func() {
	containerUpdateMu.Lock()
	mu, ok := containerUpdateLock[id]
	if !ok {
		mu = &sync.Mutex{}
		containerUpdateLock[id] = mu
	}
	containerUpdateMu.Unlock()
	mu.Lock()
	return mu.Unlock
}

func UpdateContainer(serviceContext *svc.ServiceContext, id string, name string, imageNameAndTag string, delOldContainer bool, taskID string) error {
	unlock := lockContainerUpdate(id)
	defer unlock()
	ctx := context.Background()
	serviceContext.UpdateProgress(taskID, svc.TaskProgress{
		TaskID:     taskID,
		Percentage: 0,
		Name:       name,
		Message:    "正在连接Docker",
		DetailMsg:  "正在连接Docker",
		IsDone:     false,
	})
	var oldTaskProgress, result = serviceContext.GetProgress(taskID)
	if !result {
		oldTaskProgress = svc.TaskProgress{
			Percentage: 0,
			Name:       "",
			Message:    "",
			DetailMsg:  "",
			IsDone:     false,
		}
	}
	timeout := 10
	signal := "SIGINT"

	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	oldTaskProgress.Message = "正在拉取新镜像"
	oldTaskProgress.Percentage = 10
	oldTaskProgress.DetailMsg = "正在拉取新镜像"
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	serviceContext.DockerClient.NegotiateAPIVersion(ctx)
	/* ===== 2026-11-10：拉取也要带凭据 =====
	   现象：私有仓（zchjoe/nc-bridge）在 dc 里能看到「有更新」，点更新却失败：
	       pull access denied for zchjoe/nc-bridge, may require 'docker login'
	   原因：**检测**那步早就改过（ea46863：checkSingleImage 带 docker 凭据取 manifest），
	         但**拉取**这步一直是空的 image.PullOptions{} —— 靠宿主机 Docker 守护进程的登录态。
	         dc 容器里有凭据、宿主机没有 ⇒ 能查出更新、拉不动。
	   改法：把同一份凭据以 X-Registry-Auth 传给 daemon；取不到凭据时行为与原来完全一致。 */
	pullOpts := image.PullOptions{}
	if a := registryAuthForPull(imageNameAndTag); a != "" {
		pullOpts.RegistryAuth = a
	}
	reader, err := serviceContext.DockerClient.ImagePull(ctx, imageNameAndTag, pullOpts)
	if err != nil {
		oldTaskProgress.Message = "拉取镜像失败"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		logx.Errorf("Failed to pull image: %s", err)
		return err
	}
	defer reader.Close()
	err = decodePullResp(reader, serviceContext, taskID)
	if err != nil {
		oldTaskProgress.Message = "拉取镜像失败"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		logx.Errorf("Failed to pull image: %s", err)
		return err
	}
	oldTaskProgress, result = serviceContext.GetProgress(taskID)
	if !result {
		oldTaskProgress = svc.TaskProgress{
			Percentage: 0,
			Name:       "",
			Message:    "",
			DetailMsg:  "",
			IsDone:     false,
		}
	}
	oldTaskProgress.Message = "拉取镜像成功"
	oldTaskProgress.DetailMsg = "拉取镜像成功"

	oldTaskProgress.Percentage = 30
	oldTaskProgress.Message = "正在停止容器"
	oldTaskProgress.DetailMsg = "正在停止容器"
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	stopOptions := container.StopOptions{
		Signal:  signal,
		Timeout: &timeout,
	}
	err = serviceContext.DockerClient.ContainerStop(context.Background(), id, stopOptions)
	if err != nil {
		oldTaskProgress.Message = "停止容器失败"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		return err
	}
	oldTaskProgress.Message = "容器停止成功"
	oldTaskProgress.DetailMsg = "容器停止成功"

	oldTaskProgress.Percentage = 40
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	oldTaskProgress.Message = "正在重命名旧容器"
	oldTaskProgress.DetailMsg = "正在重命名旧容器"
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	currentDate := time.Now().Format("2006-01-02-15-04-05")
	oldBackupName := name + "-" + currentDate
	err = serviceContext.DockerClient.ContainerRename(context.Background(), id, oldBackupName)
	if err != nil {
		// 旧容器还在原名下，但前面已经停掉了，尽量拉回去避免服务中断。
		if startErr := serviceContext.DockerClient.ContainerStart(context.Background(), id, container.StartOptions{}); startErr != nil {
			logx.Errorf("重命名旧容器失败，且恢复启动失败: %v", startErr)
		}
		oldTaskProgress.Message = "重命名旧容器失败"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		return err
	}
	// 从这一刻起旧容器已让出原名；后续任意一步失败都必须把旧容器改回原名并启动，
	// 否则用户会在 docker ps 里彻底找不到原本的容器。
	rollback := func(reason string) {
		if rbErr := serviceContext.DockerClient.ContainerRename(context.Background(), id, name); rbErr != nil {
			logx.Errorf("回滚：容器 %s 改回原名 %s 失败: %v（当前名 %s）", id, name, rbErr, oldBackupName)
			oldTaskProgress.DetailMsg += fmt.Sprintf("；回滚改名失败，请把容器 %s 手工改回 %s", oldBackupName, name)
			return
		}
		if rbErr := serviceContext.DockerClient.ContainerStart(context.Background(), id, container.StartOptions{}); rbErr != nil {
			logx.Errorf("回滚：启动旧容器 %s 失败: %v", id, rbErr)
			oldTaskProgress.DetailMsg += "；旧容器已改回原名但启动失败"
			return
		}
		logx.Infof("容器 %s 更新失败，已回滚旧容器: %s", name, reason)
	}
	oldTaskProgress.Message = "重命名旧容器成功"
	oldTaskProgress.DetailMsg = "重命名旧容器成功"
	oldTaskProgress.Percentage = 60
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	oldTaskProgress.Message = "正在创建新容器"
	oldTaskProgress.DetailMsg = "正在创建新容器"
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	inspectedContainer, err := serviceContext.DockerClient.ContainerInspect(ctx, id)
	if err != nil {
		oldTaskProgress.Message = "获取容器信息失败，已回滚旧容器"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		rollback(err.Error())
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		logx.Error("获取容器信息失败" + err.Error())
		return err
	}
	// 2026-11-06：**先**记下旧镜像 ID —— 下面几行会把 inspectedContainer.Image 改成
	// name:tag（重建容器要用），那之后就再也拿不到"更新前跑的是哪个镜像"了。
	// 这就是更新完成后要清理的那个镜像。
	oldImageID := inspectedContainer.Image

	inspectedContainer.Config.Hostname = ""
	inspectedContainer.Config.Image = imageNameAndTag
	inspectedContainer.Image = imageNameAndTag
	config := inspectedContainer.Config
	hostConfig := inspectedContainer.HostConfig
	networkingConfig := &network.NetworkingConfig{
		EndpointsConfig: inspectedContainer.NetworkSettings.Networks,
	}
	containerName := name
	newContainer, err := serviceContext.DockerClient.ContainerCreate(ctx, config, hostConfig, networkingConfig, nil, containerName)
	if err != nil {
		oldTaskProgress.Message = "创建新容器失败，已回滚旧容器"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		rollback(err.Error())
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		return err
	}
	oldTaskProgress.Message = "创建新容器成功"
	oldTaskProgress.DetailMsg = "创建新容器成功"
	oldTaskProgress.Percentage = 80
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	oldTaskProgress.Message = "正在启动新容器以及删除旧容器(如果不保留旧容器)"
	oldTaskProgress.DetailMsg = "正在启动新容器以及删除旧容器(如果不保留旧容器)"
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	err = serviceContext.DockerClient.ContainerStart(context.Background(), containerName, container.StartOptions{
		CheckpointID:  "",
		CheckpointDir: "",
	})
	if err != nil {
		// 先删掉占着原名的已创建容器，否则旧容器改回原名会撞名。
		if rmErr := serviceContext.DockerClient.ContainerRemove(context.Background(), newContainer.ID, container.RemoveOptions{Force: true}); rmErr != nil {
			logx.Errorf("清理未启动的新容器 %s 失败: %v", newContainer.ID, rmErr)
		}
		oldTaskProgress.Message = "启动新容器失败，已回滚旧容器"
		oldTaskProgress.DetailMsg = err.Error()
		oldTaskProgress.IsDone = true
		rollback(err.Error())
		serviceContext.UpdateProgress(taskID, oldTaskProgress)
		return err
	}
	if delOldContainer {
		err = serviceContext.DockerClient.ContainerRemove(context.Background(), id, container.RemoveOptions{})
		if err != nil {
			oldTaskProgress.Message = "删除旧容器失败"
			oldTaskProgress.DetailMsg = err.Error()
			oldTaskProgress.IsDone = true
			serviceContext.UpdateProgress(taskID, oldTaskProgress)
			return err
		}
	}
	// 2026-11-06：清理被替换掉的旧镜像。默认开（设置页可关）。
	// ⚠️ 只删旧镜像、不 prune 全局 dangling —— 免得误删别的回滚版本；
	//    清理失败**不影响**本次更新的成败（函数内部只记日志并回一句话）。
	if GetSettings().CleanOldImageOn() {
		if ok, msg := CleanupReplacedImage(serviceContext, oldImageID, imageNameAndTag); ok {
			logx.Infof("容器 %s 更新完成，%s", name, msg)
		} else {
			logx.Infof("容器 %s 更新完成，旧镜像未清理：%s", name, msg)
		}
	}

	oldTaskProgress.Message = "更新成功"
	oldTaskProgress.DetailMsg = "更新成功"
	oldTaskProgress.Percentage = 100
	oldTaskProgress.IsDone = true
	serviceContext.UpdateProgress(taskID, oldTaskProgress)
	return nil
}

func decodePullResp(reader io.Reader, ctx *svc.ServiceContext, taskID string) (err error) {
	decoder := json.NewDecoder(reader)
	var oldTaskProgress, result = ctx.GetProgress(taskID)
	if !result {
		oldTaskProgress = svc.TaskProgress{
			Percentage: 0,
			Name:       "",
			Message:    "",
			DetailMsg:  "",
			IsDone:     false,
		}
	}
	for {
		var msg dockerMsgType.JSONMessage
		if err = decoder.Decode(&msg); err != nil {
			if err == io.EOF {
				return nil
			}
			oldTaskProgress.Message = "拉取镜像失败"
			oldTaskProgress.DetailMsg = err.Error()
			oldTaskProgress.Percentage = 25
			oldTaskProgress.IsDone = true
			ctx.UpdateProgress(taskID, oldTaskProgress)
			logx.Errorf("Failed to decode pull image response: %s", err)
			return fmt.Errorf("拉取镜像失败: %w", err)
		}
		// Print the progress or error information from the response
		if msg.Error != nil {
			oldTaskProgress.Message = "拉取镜像失败"
			oldTaskProgress.DetailMsg = msg.Error.Error()
			oldTaskProgress.Percentage = 25
			oldTaskProgress.IsDone = true
			ctx.UpdateProgress(taskID, oldTaskProgress)
			logx.Errorf("Error: %s", msg.Error)
			return fmt.Errorf("拉取镜像失败: %w", msg.Error)
		} else {
			var formattedMsg string
			if msg.Progress != nil {
				// Docker 的 Progress.String() 带 "[=====>   ] " 文本进度条，
				// 直接塞进单行详情会随进度增长把后面的下载大小挤出可视区，只保留大小部分。
				progressText := msg.Progress.String()
				if idx := strings.LastIndex(progressText, "] "); idx >= 0 {
					progressText = strings.TrimSpace(progressText[idx+2:])
				}
				formattedMsg = fmt.Sprintf("进度%s: %s", msg.Status, progressText)
			} else {
				formattedMsg = fmt.Sprintf("进度%s", msg.Status)
			}
			oldTaskProgress.DetailMsg = formattedMsg
			oldTaskProgress.Percentage = 25
			ctx.UpdateProgress(taskID, oldTaskProgress)
			logx.Infof("拉取镜像进度\t %s: %s\n", msg.Status, msg.Progress)
		}
	}
}

/*
registryAuthForPull 把 dc 自己读到的 docker 凭据转成 Docker API 要的

	X-Registry-Auth 形态：**base64url(JSON{username,password,serveraddress})**。

	⚠️ module.AuthForWithSource 返回的是 base64(user:pass)（检测路径拿它拼 Basic 头），
	   两种编码不通用：直接塞给 ImagePull 会被 daemon 当成"没有凭据"。
	⚠️ 取不到 / 解不开就返回空串，让调用方走匿名拉取（与改动前行为一致，不引入新失败面）。
*/
func registryAuthForPull(imageNameAndTag string) string {
	auth, _ := module.AuthForWithSource(imageNameAndTag)
	if auth == "" {
		return ""
	}
	raw, err := base64.StdEncoding.DecodeString(auth)
	if err != nil {
		return ""
	}
	user, pass, ok := strings.Cut(string(raw), ":")
	if !ok || user == "" {
		return ""
	}
	cfg, err := json.Marshal(map[string]string{
		"username":      user,
		"password":      pass,
		"serveraddress": "https://index.docker.io/v1/",
	})
	if err != nil {
		return ""
	}
	return base64.URLEncoding.EncodeToString(cfg)
}
