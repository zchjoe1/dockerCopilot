package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"go/types"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path"
	"strconv"
	"strings"
	"sync"

	"github.com/onlyLTY/dockerCopilot/internal/config"
	"github.com/onlyLTY/dockerCopilot/internal/handler"
	"github.com/onlyLTY/dockerCopilot/internal/svc"
	MyType "github.com/onlyLTY/dockerCopilot/internal/types"
	"github.com/onlyLTY/dockerCopilot/internal/utiles"
	"github.com/robfig/cron/v3"
	"github.com/zeromicro/go-zero/core/conf"
	"github.com/zeromicro/go-zero/core/logx"
	"github.com/zeromicro/go-zero/rest"
	"github.com/zeromicro/go-zero/rest/httpx"
	"github.com/zeromicro/go-zero/rest/router"
	"github.com/zeromicro/x/errors"
	xhttp "github.com/zeromicro/x/http"
)

//go:embed front/*
var embeddedFront embed.FS

var configFile = flag.String("f", "etc/dockerCopilot.yaml", "the config file")

type UnauthorizedResponse struct {
	Code int                    `json:"code"`
	Msg  string                 `json:"msg"`
	Data map[string]interface{} `json:"data"`
}

// originGuardRouter 取代原来的 rest.WithCors("*")：
// 只允许同源页面（http(s)://<Host>）与 DC_ALLOWED_ORIGINS 里显式列出的来源跨域访问。
// 不带 Origin 的本地脚本/curl 不受影响；外部网页带陌生 Origin 时直接 403，
// 堵住「任意网页在用户浏览器里调本机 12712 接口」的跨站攻击面。
type originGuardRouter struct {
	httpx.Router
}

func (r *originGuardRouter) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	origin := req.Header.Get("Origin")
	if origin != "" {
		allowed := origin == "http://"+req.Host || origin == "https://"+req.Host
		if !allowed {
			for _, item := range strings.Split(os.Getenv("DC_ALLOWED_ORIGINS"), ",") {
				if o := strings.TrimSpace(item); o != "" && o == origin {
					allowed = true
					break
				}
			}
		}
		w.Header().Set("Vary", "Origin")
		if !allowed {
			http.Error(w, "origin not allowed", http.StatusForbidden)
			return
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
	}
	if req.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	r.Router.ServeHTTP(w, req)
}

func main() {
	logDir := "./logs"
	ErrSetupLog := SetupLog(logDir)
	if ErrSetupLog != nil {
		logx.Errorf("failed to setup log: %v", ErrSetupLog)
		os.Exit(1)
	}
	logx.SetLevel(logx.InfoLevel)

	flag.Parse()
	var c config.Config
	err := conf.Load(*configFile, &c, conf.UseEnv())
	if err != nil {
		logx.Errorf("无法加载配置文件出错: %v", err)
		logx.Errorf("请确认secretKey设置正确，要求非纯数字且大于八位")
		os.Exit(1)
	}
	server := rest.MustNewServer(c.RestConf,
		rest.WithRouter(&originGuardRouter{Router: router.NewRouter()}),
		rest.WithUnauthorizedCallback(
			func(w http.ResponseWriter, r *http.Request, err error) {
				response := UnauthorizedResponse{
					Code: http.StatusUnauthorized, // 401
					Msg:  "未授权",
					Data: map[string]interface{}{},
				}
				httpx.WriteJson(w, http.StatusUnauthorized, response)
			}))
	defer server.Stop()
	ctx := svc.NewServiceContext(c)

	// Ensure data directory and config exist (Auto-init)
	dataDir := "/data/config/image"
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		logx.Errorf("Failed to create data directory: %v", err)
	}

	imageLogosPath := "/data/config/imageLogos.js"
	if _, err := os.Stat(imageLogosPath); os.IsNotExist(err) {
		defaultConfig := []byte(`// 自定义镜像logo配置
export const customImageLogos = {
};
`)
		if err := os.WriteFile(imageLogosPath, defaultConfig, 0644); err != nil {
			logx.Errorf("Failed to create default imageLogos.js: %v", err)
		}
	}

	// 启动时先探一次镜像列表：连不上 Docker 就直接退出，避免服务起在半残状态。
	// （实际的检测与白名单过滤在下面的 checkAll 里，它会再取一次。）
	if _, err := utiles.GetImagesList(ctx); err != nil {
		logx.Errorf("panic获取镜像列表出错: %v", err)
		panic(err)
	}
	// ── 本地修改（2026-10-07）────────────────────────────────────────────
	// 设置来源优先级：/data/settings.json（网页「设置」页） > 环境变量 > 内置默认。
	// 白名单每轮现读，改完下一轮即生效；周期变更由 PUT /api/settings 动态重挂定时任务，
	// 两者都不需要重启容器。
	//
	// ① 白名单：上游每轮检查【全部】镜像，每个约 2 次 registry 请求（取 token + 取 manifest）。
	//    22 个镜像 → 每轮约 44 次；Docker Hub 匿名限流 100 次 manifest/6h/IP
	//    → 单纯调短周期会撞限流，反而查不出更新。
	// ② 周期：上游硬编码 "30 * * * *"（每小时 :30），镜像推上去最多等 1 小时才被发现；
	//    且没有任何「立即检查」HTTP 端点（GET /api/containers 只返回内存缓存）。
	utiles.LoadSettings()
	appCtx = ctx

	go checkAll()

	// 【本地新增 2026-10-07】容器资源占用（CPU/内存）后台采样，
	// 供 /api/containers 把数字直接带进卡片。详见 utiles/containerstats.go 顶部说明。
	utiles.StartStatsSampler(ctx)

	// 与 cron.ParseStandard 保持一致（含 Descriptor），否则保存 @every 表达式
	// 会通过校验却在 AddFunc 时失败，导致定时任务挂不上。
	corndanmu := cron.New(cron.WithParser(cron.NewParser(
		cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor,
	)))
	cronInst = corndanmu
	if err := applyCron(); err != nil {
		logx.Errorf("panic挂载定时任务失败: %v", err)
		panic(err)
	}
	corndanmu.Start()
	defer corndanmu.Stop()
	httpx.SetErrorHandler(func(err error) (int, any) {
		switch e := err.(type) {
		case *errors.CodeMsg:
			return http.StatusOK, xhttp.BaseResponse[types.Nil]{
				Code: e.Code,
				Msg:  e.Msg,
			}
		default:
			return http.StatusOK, xhttp.BaseResponse[types.Nil]{
				Code: 50000,
				Msg:  err.Error(),
			}
		}
	})
	handler.RegisterHandlers(server, ctx)
	RegisterHandlers(server)
	fmt.Printf("Starting server at %s:%d...\n", c.Host, c.Port)
	logx.Info("程序版本" + config.Version)
	server.Start()
}

// ── 本地新增（2026-10-07）：设置驱动的检测 ──────────────────────────
var (
	appCtx *svc.ServiceContext

	cronMu          sync.Mutex
	cronInst        *cron.Cron
	cronEntry       cron.EntryID
	cronEntryOthers cron.EntryID // 慢档（不在优先名单里的其余镜像）
)

// effectiveCron 按「设置 > 环境变量 > 默认」解析出周期表达式。
func effectiveCron() string {
	if v := strings.TrimSpace(utiles.GetSettings().CheckCron); v != "" {
		return v
	}
	if v := strings.TrimSpace(os.Getenv("CHECK_CRON")); v != "" {
		return v
	}
	return "30 * * * *"
}

// effectiveOthersCron 解析慢档周期：设置 > 环境变量 CHECK_CRON_OTHERS > 默认每天 4:30。
// 返回空串表示**关闭慢档**（显式填 off/none/-，或不设且想只跑快档时用得到）。
func effectiveOthersCron() string {
	v := strings.TrimSpace(utiles.GetSettings().CheckCronOthers)
	if v == "" {
		v = strings.TrimSpace(os.Getenv("CHECK_CRON_OTHERS"))
	}
	if v == "" {
		return "30 4 * * *" // 默认每天 4:30 查一次其余镜像
	}
	switch strings.ToLower(v) {
	case "off", "none", "-", "disable", "disabled":
		return ""
	}
	return v
}

// effectiveOnly 按「设置 > 环境变量」解析出**优先名单**原始串。
func effectiveOnly() string {
	if v := strings.TrimSpace(utiles.GetSettings().CheckOnly); v != "" {
		return v
	}
	return strings.TrimSpace(os.Getenv("CHECK_ONLY"))
}

// applyCron 用当前生效的周期重挂定时任务。
// 启动时与 PUT /api/settings 之后都会调用，所以改周期不需要重启容器。
//
// 先校验快档与慢档两个表达式，全部合法后才摘旧任务；否则一次非法配置
// 会把快档任务摘掉却挂不上新任务，导致所有镜像更新检查静默停摆。
func applyCron() error {
	expr := effectiveCron()
	othersExpr := effectiveOthersCron() // 空串 = 关闭慢档
	if _, err := cron.ParseStandard(expr); err != nil {
		return fmt.Errorf("cron 表达式 %q 无效（需要 5 段：分 时 日 月 周）: %w", expr, err)
	}
	if othersExpr != "" {
		if _, err := cron.ParseStandard(othersExpr); err != nil {
			return fmt.Errorf("慢档 cron 表达式 %q 无效（需要 5 段：分 时 日 月 周）: %w", othersExpr, err)
		}
	}

	cronMu.Lock()
	defer cronMu.Unlock()
	if cronInst == nil {
		return nil
	}
	oldEntry, oldEntryOthers := cronEntry, cronEntryOthers
	id, err := cronInst.AddFunc(expr, checkAll)
	if err != nil {
		return fmt.Errorf("cron 表达式 %q 挂载失败: %w", expr, err)
	}
	var id2 cron.EntryID
	if othersExpr != "" {
		id2, err = cronInst.AddFunc(othersExpr, checkOthers)
		if err != nil {
			// 新任务挂失败时回滚刚挂的快档，旧任务始终保持不动。
			cronInst.Remove(id)
			return fmt.Errorf("慢档 cron 表达式 %q 挂载失败: %w", othersExpr, err)
		}
	}
	// 新任务全部挂成功后才摘旧任务；慢档从「开启」改为「关闭」时 id2=0 一并摘旧。
	if oldEntry != 0 {
		cronInst.Remove(oldEntry)
	}
	if oldEntryOthers != 0 {
		cronInst.Remove(oldEntryOthers)
	}
	cronEntry, cronEntryOthers = id, id2
	logx.Infof("镜像更新检测周期: 优先名单 %q / 其余 %q（可在「设置」页修改，无需重启）", expr, othersExpr)
	return nil
}

// checkAll 是**快档**：只查优先名单（名单为空则查全部）。启动时与每轮定时都会调用。
func checkAll() {
	if appCtx == nil {
		return
	}
	l, err := utiles.GetImagesList(appCtx)
	if err != nil {
		logx.Errorf("panic获取镜像列表出错: %v", err)
		panic(err)
	}
	only := utiles.SplitList(effectiveOnly())
	if len(only) == 0 {
		appCtx.HubImageInfo.CheckUpdate(appCtx.DockerClient, l)
		return
	}
	filtered := make([]MyType.Image, 0, len(only))
	for _, img := range l {
		for _, n := range only {
			if img.ImageName == n {
				filtered = append(filtered, img)
				break
			}
		}
	}
	logx.Infof("快档：优先名单命中 %d / %d 个镜像", len(filtered), len(l))
	appCtx.HubImageInfo.CheckUpdate(appCtx.DockerClient, filtered)
}

// checkOthers 是**慢档**：只查**不在**优先名单里的其余镜像（2026-10-07 新增）。
// 名单为空时快档已经查了全部，这里直接返回，避免同一轮重复请求。
func checkOthers() {
	if appCtx == nil {
		return
	}
	only := utiles.SplitList(effectiveOnly())
	if len(only) == 0 {
		return // 没有优先名单 → 快档就是全量，慢档无事可做
	}
	l, err := utiles.GetImagesList(appCtx)
	if err != nil {
		logx.Errorf("慢档获取镜像列表出错: %v", err)
		return
	}
	rest := make([]MyType.Image, 0, len(l))
	for _, img := range l {
		hit := false
		for _, n := range only {
			if img.ImageName == n {
				hit = true
				break
			}
		}
		if !hit {
			rest = append(rest, img)
		}
	}
	if len(rest) == 0 {
		logx.Infof("慢档：没有需要检查的其余镜像")
		return
	}
	logx.Infof("慢档：检查其余 %d / %d 个镜像", len(rest), len(l))
	appCtx.HubImageInfo.CheckUpdate(appCtx.DockerClient, rest)
}

// settingsView 是 GET /api/settings 的返回：既给出已保存的值，
// 也给出「实际生效值」，这样界面能显示 env 兜底的结果。
type settingsView struct {
	CheckOnly           string `json:"checkOnly"`
	CheckCron           string `json:"checkCron"`
	CheckCronOthers     string `json:"checkCronOthers"`
	CleanOldImage       bool   `json:"cleanOldImage"`
	EffectiveOnly       string `json:"effectiveOnly"`
	EffectiveCron       string `json:"effectiveCron"`
	EffectiveOthersCron string `json:"effectiveOthersCron"`
	SettingsFile        string `json:"settingsFile"`
}

// buildSettingsView 是 GET / PUT /api/settings 唯一的响应构造入口。
// PUT 也复用它，避免漏字段导致前端保存后把慢档周期清空、勾选重置。
func buildSettingsView() settingsView {
	s := utiles.GetSettings()
	return settingsView{
		CheckOnly:           s.CheckOnly,
		CheckCron:           s.CheckCron,
		CheckCronOthers:     s.CheckCronOthers,
		CleanOldImage:       s.CleanOldImageOn(),
		EffectiveOnly:       effectiveOnly(),
		EffectiveCron:       effectiveCron(),
		EffectiveOthersCron: effectiveOthersCron(),
		SettingsFile:        utiles.SettingsPath,
	}
}

func settingsGetHandler(w http.ResponseWriter, r *http.Request) {
	// 用 types.Resp 包一层：本项目的接口都是 {code,msg,data} 结构，
	// 前端（以及其它调用方）按 j.data 取值。httpx.OkJson 是裸返回，不能用。
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: buildSettingsView(),
	})
}

func settingsPutHandler(w http.ResponseWriter, r *http.Request) {
	var body utiles.Settings
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.WriteJson(w, http.StatusOK, xhttp.BaseResponse[types.Nil]{Code: 40000, Msg: "请求体不是合法 JSON: " + err.Error()})
		return
	}
	body.CheckOnly = strings.TrimSpace(body.CheckOnly)
	body.CheckCron = strings.TrimSpace(body.CheckCron)
	body.CheckCronOthers = strings.TrimSpace(body.CheckCronOthers)

	// 先校验 cron 再落盘，避免存进去一个永远挂不上的表达式。
	if body.CheckCron != "" {
		if _, err := cron.ParseStandard(body.CheckCron); err != nil {
			httpx.WriteJson(w, http.StatusOK, xhttp.BaseResponse[types.Nil]{
				Code: 40001,
				Msg:  fmt.Sprintf("cron 表达式 %q 无效（需要 5 段：分 时 日 月 周，例如 */5 * * * *）: %v", body.CheckCron, err),
			})
			return
		}
	}
	if body.CheckCronOthers != "" {
		if _, err := cron.ParseStandard(body.CheckCronOthers); err != nil {
			// 允许 off/none/- 表示关闭慢档，它们不是 cron 表达式
			switch strings.ToLower(body.CheckCronOthers) {
			case "off", "none", "-", "disable", "disabled":
			default:
				httpx.WriteJson(w, http.StatusOK, xhttp.BaseResponse[types.Nil]{
					Code: 40001,
					Msg:  fmt.Sprintf("慢档 cron 表达式 %q 无效（需要 5 段，或填 off 关闭）: %v", body.CheckCronOthers, err),
				})
				return
			}
		}
	}
	if err := utiles.SaveSettings(body); err != nil {
		httpx.WriteJson(w, http.StatusOK, xhttp.BaseResponse[types.Nil]{Code: 50000, Msg: "写入设置失败: " + err.Error()})
		return
	}
	if err := applyCron(); err != nil {
		httpx.WriteJson(w, http.StatusOK, xhttp.BaseResponse[types.Nil]{Code: 40001, Msg: err.Error()})
		return
	}
	logx.Infof("设置已更新: 优先名单=%q 快档=%q 慢档=%q", body.CheckOnly, effectiveCron(), effectiveOthersCron())
	go checkAll()    // 改完立刻按新名单跑一轮快档，不用等下一个周期
	go checkOthers() // 慢档也顺带跑一次，便于确认补集对不对
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: buildSettingsView(),
	})
}

// ── 本地新增（2026-10-07）：飞牛 compose 项目的读取 / 编辑 / 一键生效 ──────
//
// 项目名走查询参数或 JSON body，不用路径参数 —— 少依赖一层 go-zero 的
// 路径参数提取方式。名字合法性由 utiles 侧白名单兜底（禁止 ../ 穿越）。
type composeBody struct {
	Name    string `json:"name"`
	Content string `json:"content"`
	Action  string `json:"action"`
}

func composeListHandler(w http.ResponseWriter, r *http.Request) {
	projects, err := utiles.ListComposeProjects()
	if err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 50000, Msg: err.Error()})
		return
	}
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: map[string]interface{}{
			"root":      utiles.ComposeRoot,
			"bin":       utiles.ComposeBinPath(),
			"available": utiles.ComposeAvailable(),
			"projects":  projects,
		},
	})
}

func composeGetHandler(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if name == "" {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40000, Msg: "缺少 name 参数"})
		return
	}
	p, content, err := utiles.ReadCompose(name)
	if err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40001, Msg: err.Error()})
		return
	}
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: map[string]interface{}{"project": p, "content": content},
	})
}

func composePutHandler(w http.ResponseWriter, r *http.Request) {
	var body composeBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40000, Msg: "请求体不是合法 JSON: " + err.Error()})
		return
	}
	backup, err := utiles.SaveCompose(strings.TrimSpace(body.Name), body.Content)
	if err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 50000, Msg: err.Error()})
		return
	}
	logx.Infof("compose 已保存: %s（备份 %s）", body.Name, backup)
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: map[string]interface{}{"backup": backup},
	})
}

func composeApplyHandler(w http.ResponseWriter, r *http.Request) {
	var body composeBody
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40000, Msg: "请求体不是合法 JSON: " + err.Error()})
		return
	}
	name := strings.TrimSpace(body.Name)
	// 即使失败也把命令输出带回前端：出错时那段输出才是最有用的信息。
	out, err := utiles.ApplyCompose(name, strings.TrimSpace(body.Action))
	code, msg := 200, "success"
	if err != nil {
		code, msg = 50000, err.Error()
	}
	logx.Infof("compose 生效: %s action=%q err=%v", name, body.Action, err)
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: code,
		Msg:  msg,
		Data: map[string]interface{}{"output": out, "ok": err == nil},
	})
}

// POST /api/image/tag  {source, target}
//
// 给本地已有镜像重打一个标签。加它是因为一个具体处境：
// CI 推的标签是 zchjoe/dockercopilot:latest，而飞牛上现存的镜像是 :local，
// 飞牛的镜像拉取又是坏的（errno 52428822），compose 见到本地没有 :latest 就会去拉、然后失败。
// 有了这个接口就能就地 :local → :latest，不用拉任何东西。
func imageTagHandler(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Source string `json:"source"`
		Target string `json:"target"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40000, Msg: "请求体不是合法 JSON: " + err.Error()})
		return
	}
	body.Source = strings.TrimSpace(body.Source)
	body.Target = strings.TrimSpace(body.Target)
	if body.Source == "" || body.Target == "" {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 40000, Msg: "需要 source 和 target，例如 {\"source\":\"zchjoe/dockercopilot:local\",\"target\":\"zchjoe/dockercopilot:latest\"}"})
		return
	}
	if appCtx == nil || appCtx.DockerClient == nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 50000, Msg: "docker client 未就绪"})
		return
	}
	if err := appCtx.DockerClient.ImageTag(context.Background(), body.Source, body.Target); err != nil {
		httpx.WriteJson(w, http.StatusOK, MyType.Resp{Code: 50000, Msg: "打标签失败: " + err.Error()})
		return
	}
	logx.Infof("镜像已打标签: %s -> %s", body.Source, body.Target)
	httpx.WriteJson(w, http.StatusOK, MyType.Resp{
		Code: 200,
		Msg:  "success",
		Data: map[string]string{"source": body.Source, "target": body.Target},
	})
}

// 静态资源内存缓存：embed.FS 只读、内容固定，按内容 sha256 生成 ETag。
// 文件名不变但内容更新时 ETag 也会变，避免 immutable 长缓存导致部署后仍用旧 JS。
type cachedStaticEntry struct {
	etag   string
	status int
	header http.Header
	raw    []byte
	gz     []byte
}

var staticCache sync.Map // URL path -> *cachedStaticEntry

type captureResponseWriter struct {
	header http.Header
	status int
	buf    bytes.Buffer
}

func (c *captureResponseWriter) Header() http.Header { return c.header }
func (c *captureResponseWriter) WriteHeader(code int) {
	if c.status == 0 {
		c.status = code
	}
}
func (c *captureResponseWriter) Write(p []byte) (int, error) {
	if c.status == 0 {
		c.status = http.StatusOK
	}
	return c.buf.Write(p)
}

func copyHeader(dst, src http.Header) {
	for k, vv := range src {
		dst[k] = append([]string(nil), vv...)
	}
}

func compressibleContentType(ct string) bool {
	ct = strings.ToLower(strings.TrimSpace(strings.Split(ct, ";")[0]))
	switch ct {
	case "text/html", "text/css", "text/javascript", "application/javascript",
		"application/json", "image/svg+xml", "text/plain", "application/manifest+json":
		return true
	}
	return false
}

// addVary 合并 Vary 头，不覆盖外层 originGuardRouter 设置的 Vary: Origin。
func addVary(h http.Header, token string) {
	for _, v := range h.Values("Vary") {
		for _, part := range strings.Split(v, ",") {
			if strings.EqualFold(strings.TrimSpace(part), token) {
				return
			}
		}
	}
	h.Add("Vary", token)
}

// matchETag 支持逗号列表与弱 ETag（W/"..."）。
func matchETag(header, etag string) bool {
	for _, item := range strings.Split(header, ",") {
		item = strings.TrimSpace(item)
		if strings.HasPrefix(item, "W/") {
			item = strings.TrimSpace(item[2:])
		}
		if item == "*" || item == etag {
			return true
		}
	}
	return false
}

// cachedStatic 给静态资源补 ETag（304 条件请求）与 gzip 文本压缩。
// 首次请求捕获响应并缓存；条件命中只回 304，二次打开几乎零传输。
// handlerID 区分不同包装的 next，避免不同响应共享同一缓存 key。
func cachedStatic(handlerID string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := handlerID + "|" + path.Clean(r.URL.Path)
		v, ok := staticCache.Load(key)
		if !ok {
			cap := &captureResponseWriter{header: make(http.Header), status: http.StatusOK}
			next.ServeHTTP(cap, r)
			sum := sha256.Sum256(cap.buf.Bytes())
			e := &cachedStaticEntry{
				etag:   `"` + hex.EncodeToString(sum[:8]) + `"`,
				status: cap.status,
				header: cap.header.Clone(),
				raw:    cap.buf.Bytes(),
			}
			if e.status == http.StatusOK && compressibleContentType(e.header.Get("Content-Type")) && e.header.Get("Content-Encoding") == "" {
				var gzBuf bytes.Buffer
				gz := gzip.NewWriter(&gzBuf)
				_, _ = gz.Write(e.raw)
				_ = gz.Close()
				e.gz = gzBuf.Bytes()
			}
			if e.status == http.StatusOK {
				staticCache.Store(key, e)
			}
			v = e
		}
		e := v.(*cachedStaticEntry)
		if e.status != http.StatusOK {
			copyHeader(w.Header(), e.header)
			w.WriteHeader(e.status)
			_, _ = w.Write(e.raw)
			return
		}
		w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
		w.Header().Set("ETag", e.etag)
		if len(e.gz) > 0 {
			addVary(w.Header(), "Accept-Encoding")
		}
		if matchETag(r.Header.Get("If-None-Match"), e.etag) {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		copyHeader(w.Header(), e.header)
		w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
		w.Header().Set("ETag", e.etag)
		if len(e.gz) > 0 && strings.Contains(strings.ToLower(r.Header.Get("Accept-Encoding")), "gzip") {
			w.Header().Set("Content-Encoding", "gzip")
			addVary(w.Header(), "Accept-Encoding")
			w.Header().Set("Content-Length", strconv.Itoa(len(e.gz)))
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write(e.gz)
			return
		}
		w.Header().Set("Content-Length", strconv.Itoa(len(e.raw)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(e.raw)
	})
}

func RegisterHandlers(engine *rest.Server) {
	frontFS, err := fs.Sub(embeddedFront, "front")
	if err != nil {
		log.Fatal(err)
	}

	frontFileServer := cachedStatic("front", http.StripPrefix("/manager", http.FileServer(http.FS(frontFS))))

	// 【本地新增 2026-11-02】首页注入「自动登录」：local 分支已去掉后端密码校验，
	// 但前端仍会先弹登录框（它只看 localStorage 里有没有 docker_copilot_token）。
	// 这里在任何 index.html 响应前插一段脚本：没有 token 就静默换取一个再刷新 ⇒ 打开即进。
	// 键名与前端一致（从打包产物里确认：localStorage.setItem("docker_copilot_token")），
	// 登录接口是 POST /api/auth（multipart，字段 secretKey）。
	injectAutoLogin := func(html []byte) []byte {
		const marker = "docker_copilot_token"
		if strings.Contains(string(html), marker) {
			return html
		}
		snippet := "<script>\n(function(){\n  try{\n    var K=\"docker_copilot_token\";\n    if(localStorage.getItem(K)) return;\n    var fd=new FormData(); fd.append(\"secretKey\",\"\");\n    fetch(\"/api/auth\",{method:\"POST\",body:fd})\n      .then(function(r){return r.json();})\n      .then(function(d){var j=d&&d.data&&d.data.jwt; if(j){localStorage.setItem(K,j); location.reload();}})\n      .catch(function(){});\n  }catch(e){}\n})();\n</script>\n"
		return []byte(strings.Replace(string(html), "</body>", snippet+"</body>", 1))
	}
	indexHandler := cachedStatic("index", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, err := fs.ReadFile(frontFS, "index.html")
		if err != nil {
			frontFileServer.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(injectAutoLogin(b))
	})).ServeHTTP

	assetsHandler := cachedStatic("assets", http.FileServer(http.FS(frontFS)))

	// Serve custom icons
	iconFileServer := http.StripPrefix("/src/config/image/", http.FileServer(http.Dir("/data/config/image")))
	engine.AddRoutes(
		[]rest.Route{
			{
				Method: http.MethodGet,
				Path:   "/src/config/image/:file",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					iconFileServer.ServeHTTP(w, r)
				},
			},
		},
	)

	// 【本地新增 2026-10-07】设置接口：网页「设置」页读写白名单与检测周期。
	engine.AddRoutes(
		[]rest.Route{
			{
				Method:  http.MethodGet,
				Path:    "/api/settings",
				Handler: settingsGetHandler,
			},
			{
				Method:  http.MethodPut,
				Path:    "/api/settings",
				Handler: settingsPutHandler,
			},
		},
	)

	// 【本地新增 2026-10-07】飞牛 compose：列表 / 读取 / 保存 / 一键生效。
	engine.AddRoutes(
		[]rest.Route{
			{
				Method:  http.MethodGet,
				Path:    "/api/compose",
				Handler: composeListHandler,
			},
			{
				Method:  http.MethodGet,
				Path:    "/api/compose/file",
				Handler: composeGetHandler,
			},
			{
				Method:  http.MethodPut,
				Path:    "/api/compose/file",
				Handler: composePutHandler,
			},
			{
				Method:  http.MethodPost,
				Path:    "/api/compose/apply",
				Handler: composeApplyHandler,
			},
			{
				Method:  http.MethodPost,
				Path:    "/api/image/tag",
				Handler: imageTagHandler,
			},
			// 【本地新增 2027-01-01】容器日志：列表 + SSE 实时流。
			{
				Method: http.MethodGet,
				Path:   "/api/logs/containers",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					utiles.LogsContainersHandler(appCtx, w, r)
				},
			},
			{
				Method: http.MethodGet,
				Path:   "/api/logs/stream",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					utiles.LogsStreamHandler(appCtx, w, r)
				},
			},
		},
	)

	engine.AddRoutes(
		[]rest.Route{
			{
				Method:  http.MethodGet,
				Path:    "/manager",
				Handler: indexHandler,
			},
			{
				Method: http.MethodGet,
				Path:   "/manager/:path",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					// 带扩展名的静态资源仍走文件服务；其余（SPA 路由）一律回 index 并注入自动登录
					if idx := strings.LastIndex(r.URL.Path, "/"); idx >= 0 {
						if strings.Contains(r.URL.Path[idx:], ".") {
							frontFileServer.ServeHTTP(w, r)
							return
						}
					}
					indexHandler(w, r)
				},
			},
			{
				Method: http.MethodGet,
				Path:   "/manager/assets/:path",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					frontFileServer.ServeHTTP(w, r)
				},
			},
			{
				Method: http.MethodGet,
				Path:   "/assets/:path",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					assetsHandler.ServeHTTP(w, r)
				},
			},
			// 【本地新增 2026-10-07】PWA 资源。
			// index.html 引用了 /logo.png 和 /manifest.json，但上游既没提供这两个文件、
			// 也没注册对应路由，一直是 404（浏览器控制台能看到）。
			// 现在文件已放进 front/，这里补上路由；assetsHandler 就是 frontFS 的根，
			// 请求路径与文件名一致，直接转过去即可。
			{
				Method: http.MethodGet,
				Path:   "/logo.png",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					assetsHandler.ServeHTTP(w, r)
				},
			},
			{
				Method: http.MethodGet,
				Path:   "/manifest.json",
				Handler: func(w http.ResponseWriter, r *http.Request) {
					assetsHandler.ServeHTTP(w, r)
				},
			},
		},
	)
}

// 检查并创建日志目录
func ensureLogDirectory(logDir string) error {
	if _, err := os.Stat(logDir); os.IsNotExist(err) {
		return os.MkdirAll(logDir, 0755) // 创建目录并设置权限
	}
	return nil
}

// SetupLog 初始化日志设置
func SetupLog(logDir string) error {
	// 检查日志目录是否存在
	if err := ensureLogDirectory(logDir); err != nil {
		return fmt.Errorf("failed to create log directory: %v", err)
	}

	logConf := logx.LogConf{
		Path:     logDir,
		Level:    "info",
		KeepDays: 7,
		Compress: true,
		Mode:     "file",
	}
	logx.MustSetup(logConf)
	logx.AddWriter(logx.NewWriter(os.Stdout))
	return nil
}
