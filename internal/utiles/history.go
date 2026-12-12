package utiles

// 舰队历史缓冲：每轮采样记一个点（运行中数、平均 CPU、内存合计）。
// 只存内存，重启即空（用户已接受）；给趋势图与「较 5 分钟前」用。

import (
	"sync"
	"time"
)

const (
	HistoryWindow = 30 * time.Minute
	HistoryMax    = 360 // 5 秒一点 × 30 分钟 = 360
)

type FleetPoint struct {
	At      int64   `json:"at"`
	Running int     `json:"running"`
	CPUAvg  float64 `json:"cpuAvg"`
	MemSum  uint64  `json:"memSum"`
}

type historyStore struct {
	mu     sync.RWMutex
	points []FleetPoint
}

var fleetHistory = &historyStore{points: make([]FleetPoint, 0, HistoryMax)}

// AppendFleetPoint 写入一轮采样，自动裁剪时间窗与点数上限。
func AppendFleetPoint(p FleetPoint) {
	fleetHistory.mu.Lock()
	defer fleetHistory.mu.Unlock()
	p.At = time.Now().UnixMilli()
	points := append(fleetHistory.points, p)
	cut := p.At - HistoryWindow.Milliseconds()
	kept := points[:0]
	for _, x := range points {
		if x.At >= cut {
			kept = append(kept, x)
		}
	}
	if len(kept) > HistoryMax {
		kept = kept[len(kept)-HistoryMax:]
	}
	fleetHistory.points = kept
}

// GetFleetHistory 返回历史点副本（给接口 JSON 序列化，不暴露内部切片）。
func GetFleetHistory() []FleetPoint {
	fleetHistory.mu.RLock()
	defer fleetHistory.mu.RUnlock()
	out := make([]FleetPoint, len(fleetHistory.points))
	copy(out, fleetHistory.points)
	return out
}
