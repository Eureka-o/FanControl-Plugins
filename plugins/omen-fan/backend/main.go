package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	pluginID        = "omen-fan"
	pluginVersion   = "1.0.0"
	protocolVersion = 1

	cmdSetFanLevel  uint32 = 0x2E
	cmdSetFanMode   uint32 = 0x1A
	cmdSetMaxFan    uint32 = 0x27
	cmdCurrentLevel uint32 = 0x2D

	safeDefaultMinLevel = 8
	safeDefaultMaxLevel = 55
	maxCommandLogs      = 40
)

type sidecarEnvelope struct {
	Type            string          `json:"type"`
	ProtocolVersion int             `json:"protocolVersion,omitempty"`
	PluginID        string          `json:"pluginId,omitempty"`
	Version         string          `json:"version,omitempty"`
	Supported       *bool           `json:"supported,omitempty"`
	Reason          string          `json:"reason,omitempty"`
	Capabilities    []string        `json:"capabilities,omitempty"`
	ID              string          `json:"id,omitempty"`
	Method          string          `json:"method,omitempty"`
	Event           string          `json:"event,omitempty"`
	OK              bool            `json:"ok,omitempty"`
	Error           string          `json:"error,omitempty"`
	Payload         json.RawMessage `json:"payload,omitempty"`
}

type FanTypeDescriptor struct {
	Index int    `json:"index"`
	Raw   int    `json:"raw"`
	Type  string `json:"type"`
}

type WMIProbeResult struct {
	Supported            bool                `json:"supported"`
	Category             string              `json:"category"`
	Reason               string              `json:"reason"`
	BiosReturnCode       uint32              `json:"biosReturnCode,omitempty"`
	AdapterWatts         int                 `json:"adapterWatts,omitempty"`
	ThermalPolicyVersion int                 `json:"thermalPolicyVersion,omitempty"`
	SwFanControl         bool                `json:"swFanControl"`
	FanCount             int                 `json:"fanCount"`
	FanTypes             []FanTypeDescriptor `json:"fanTypes"`
	CPULevel             int                 `json:"cpuLevel"`
	GPULevel             int                 `json:"gpuLevel"`
	MaxCPULevel          int                 `json:"maxCpuLevel"`
	MaxGPULevel          int                 `json:"maxGpuLevel"`
}

type WMICommandResult struct {
	OK             bool
	BiosReturnCode uint32
	Category       string
	Message        string
	Data           []byte
}

type CommandTraceEntry struct {
	Timestamp      int64  `json:"timestamp"`
	Operation      string `json:"operation"`
	CommandType    string `json:"commandType"`
	PayloadHex     string `json:"payloadHex"`
	Simulated      bool   `json:"simulated"`
	DryRun         bool   `json:"dryRun"`
	OK             bool   `json:"ok"`
	BiosReturnCode string `json:"biosReturnCode,omitempty"`
	Message        string `json:"message"`
}

type SafetyOptions struct {
	RestoreBiosOnExit bool `json:"restoreBiosOnExit"`
	DryRunWrites      bool `json:"dryRunWrites"`
	SimulationMode    bool `json:"simulationMode"`
}

type TelemetrySnapshot struct {
	CPUTemp       float64 `json:"cpuTemp"`
	GPUTemp       float64 `json:"gpuTemp"`
	CPUPowerWatts float64 `json:"cpuPowerWatts"`
	GPUPowerWatts float64 `json:"gpuPowerWatts"`
	CPUModel      string  `json:"cpuModel"`
	GPUModel      string  `json:"gpuModel"`
	BridgeOK      bool    `json:"bridgeOk"`
}

type ManualTargets struct {
	CPURPM int  `json:"cpuRpm"`
	GPURPM int  `json:"gpuRpm"`
	Linked bool `json:"linked"`
}

type OmenStatus struct {
	PluginVersion string              `json:"pluginVersion"`
	HardwareMode  string              `json:"hardwareMode"` // "live" | "preview"
	WMIProbe      WMIProbeResult      `json:"wmiProbe"`
	DeviceName    string              `json:"deviceName"`
	CPUModel      string              `json:"cpuModel"`
	GPUModel      string              `json:"gpuModel"`
	CPUTemp       float64             `json:"cpuTemp"`
	GPUTemp       float64             `json:"gpuTemp"`
	CPUPowerWatts float64             `json:"cpuPowerWatts"`
	GPUPowerWatts float64             `json:"gpuPowerWatts"`
	BridgeOK      bool                `json:"bridgeOk"`
	CPURPM        int                 `json:"cpuRpm"`
	GPURPM        int                 `json:"gpuRpm"`
	CPULevel      int                 `json:"cpuLevel"`
	GPULevel      int                 `json:"gpuLevel"`
	MinFanRPM     int                 `json:"minFanRpm"`
	MaxFanRPM     int                 `json:"maxFanRpm"`
	ThermalMode   string              `json:"thermalMode"` // quiet | balanced | performance | master
	ControlMode   string              `json:"controlMode"` // bios-auto | curve | manual
	MaxFan        bool                `json:"maxFan"`
	ControlActive bool                `json:"controlActive"`
	RPMEstimated  bool                `json:"rpmEstimated"`
	Manual        ManualTargets       `json:"manual"`
	Curves        DualFanCurves       `json:"curves"`
	Safety        SafetyOptions       `json:"safety"`
	CommandLogs   []CommandTraceEntry `json:"commandLogs"`
	LastUpdated   int64               `json:"lastUpdated"`
}

type persistedState struct {
	ThermalMode string        `json:"thermalMode"`
	ControlMode string        `json:"controlMode"`
	Manual      ManualTargets `json:"manual"`
	Curves      DualFanCurves `json:"curves"`
}

type HardwareInterface interface {
	Probe() WMIProbeResult
	Invoke(commandType uint32, payload []byte) WMICommandResult
}

type realHardware struct{}

func (realHardware) Probe() WMIProbeResult {
	return ProbeHardware()
}

func (realHardware) Invoke(commandType uint32, payload []byte) WMICommandResult {
	return InvokeBIOSCommand(commandType, payload)
}

func parseWMIProbeBuffers(design, fanState, fanType, levels, table []byte) WMIProbeResult {
	out := WMIProbeResult{
		FanCount:    2,
		MaxCPULevel: safeDefaultMaxLevel,
		MaxGPULevel: safeDefaultMaxLevel,
	}
	if len(design) >= 5 {
		out.AdapterWatts = int(design[0]) | (int(design[1]) << 8)
		out.ThermalPolicyVersion = int(design[3])
		out.SwFanControl = (design[4] & 0x01) != 0
	}
	if len(fanState) >= 1 && fanState[0] > 0 && fanState[0] <= 4 {
		out.FanCount = int(fanState[0])
	}
	for i := 0; i < 4 && i < len(fanType); i++ {
		if fanType[i] == 0 {
			continue
		}
		out.FanTypes = append(out.FanTypes, FanTypeDescriptor{
			Index: i + 1,
			Raw:   int(fanType[i]),
			Type:  fanTypeName(int(fanType[i])),
		})
	}
	if len(levels) >= 2 {
		out.CPULevel = int(levels[0])
		out.GPULevel = int(levels[1])
	}
	if len(table) > 0 {
		inferred := 0
		for _, v := range table {
			if v > 0 && v <= 100 && int(v) > inferred {
				inferred = int(v)
			}
		}
		if inferred >= 20 && inferred <= 100 && inferred >= out.CPULevel && inferred >= out.GPULevel {
			out.MaxCPULevel = inferred
			out.MaxGPULevel = inferred
		}
	}
	return out
}

func fanTypeName(v int) string {
	switch v {
	case 1:
		return "cpu"
	case 2:
		return "gpu"
	case 3:
		return "exhaust"
	case 4:
		return "pump"
	case 5:
		return "intake"
	default:
		return "unknown"
	}
}

type OmenServer struct {
	hw      HardwareInterface
	dataDir string

	writeMu sync.Mutex
	out     *json.Encoder

	mu          sync.Mutex
	status      OmenStatus
	cpuSmooth   CurveSmoothingState
	gpuSmooth   CurveSmoothingState
	lastSentCPU int
	lastSentGPU int
}

func NewOmenServer(hw HardwareInterface, dataDir string, output io.Writer) *OmenServer {
	enc := json.NewEncoder(output)
	enc.SetEscapeHTML(false)

	s := &OmenServer{
		hw:      hw,
		dataDir: dataDir,
		out:     enc,
	}
	probe := hw.Probe()
	s.status = initialStatusFromProbe(probe)
	s.loadPersistedState()
	return s
}

func initialStatusFromProbe(probe WMIProbeResult) OmenStatus {
	minLvl := safeDefaultMinLevel
	maxLvl := maxInt(probe.MaxCPULevel, probe.MaxGPULevel)
	if maxLvl < 35 || maxLvl > 100 {
		maxLvl = safeDefaultMaxLevel
	}
	minRPM := minLvl * 100
	maxRPM := maxLvl * 100
	mode := "preview"
	deviceName := "HP OMEN (预览模拟)"
	cpuRPM := 2100
	gpuRPM := 1900
	if probe.Supported {
		mode = "live"
		deviceName = "HP OMEN WMI"
		if probe.CPULevel > 0 {
			cpuRPM = probe.CPULevel * 100
		}
		if probe.GPULevel > 0 {
			gpuRPM = probe.GPULevel * 100
		}
	}
	return OmenStatus{
		PluginVersion: pluginVersion,
		HardwareMode:  mode,
		WMIProbe:      probe,
		DeviceName:    deviceName,
		CPUModel:      "Host CPU",
		GPUModel:      "Host GPU",
		CPUTemp:       52,
		GPUTemp:       47,
		CPURPM:        cpuRPM,
		GPURPM:        gpuRPM,
		CPULevel:      cpuRPM / 100,
		GPULevel:      gpuRPM / 100,
		MinFanRPM:     minRPM,
		MaxFanRPM:     maxRPM,
		ThermalMode:   "balanced",
		ControlMode:   "bios-auto",
		RPMEstimated:  true,
		Manual: ManualTargets{
			CPURPM: clampInt(2800, minRPM, maxRPM),
			GPURPM: clampInt(2600, minRPM, maxRPM),
			Linked: true,
		},
		Curves: DualFanCurves{
			CPU: DefaultCurvePreset("balanced", minRPM, maxRPM),
			GPU: DefaultCurvePreset("balanced", minRPM, maxRPM),
		},
		Safety: SafetyOptions{
			RestoreBiosOnExit: true,
			DryRunWrites:      false,
			SimulationMode:    false,
		},
		CommandLogs: []CommandTraceEntry{},
		LastUpdated: time.Now().UnixMilli(),
	}
}

func (s *OmenServer) Run(input io.Reader) error {
	// Emit protocol v1 hello immediately.
	supported := true
	if err := s.writeEnvelope(sidecarEnvelope{
		Type:            "hello",
		ProtocolVersion: protocolVersion,
		PluginID:        pluginID,
		Version:         pluginVersion,
		Supported:       &supported,
		Capabilities:    []string{"status", "fan-control", "system-telemetry"},
	}); err != nil {
		return err
	}

	stopTick := make(chan struct{})
	defer close(stopTick)
	go s.controlLoop(stopTick)

	scanner := bufio.NewScanner(input)
	scanner.Buffer(make([]byte, 0, 16*1024), 1<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var msg sidecarEnvelope
		if err := json.Unmarshal([]byte(line), &msg); err != nil {
			fmt.Fprintf(os.Stderr, "invalid json input: %v\n", err)
			continue
		}
		switch msg.Type {
		case "event":
			s.handleHostEvent(msg)
		case "request":
			shouldExit := s.handleRequest(msg)
			if shouldExit {
				return nil
			}
		}
	}
	return scanner.Err()
}

func (s *OmenServer) writeEnvelope(env sidecarEnvelope) error {
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	return s.out.Encode(env)
}

func (s *OmenServer) emitStatusEvent() {
	s.mu.Lock()
	snap := s.snapshotLocked()
	s.mu.Unlock()
	raw, err := json.Marshal(snap)
	if err != nil {
		return
	}
	_ = s.writeEnvelope(sidecarEnvelope{
		Type:    "event",
		Event:   "status-changed",
		Payload: raw,
	})
}

func (s *OmenServer) handleHostEvent(msg sidecarEnvelope) {
	switch msg.Event {
	case "system-telemetry":
		var t TelemetrySnapshot
		if err := json.Unmarshal(msg.Payload, &t); err != nil {
			return
		}
		s.mu.Lock()
		if t.CPUTemp > 0 {
			s.status.CPUTemp = t.CPUTemp
		}
		if t.GPUTemp > 0 {
			s.status.GPUTemp = t.GPUTemp
		}
		if t.CPUPowerWatts >= 0 && !math.IsNaN(t.CPUPowerWatts) {
			s.status.CPUPowerWatts = t.CPUPowerWatts
		}
		if t.GPUPowerWatts >= 0 && !math.IsNaN(t.GPUPowerWatts) {
			s.status.GPUPowerWatts = t.GPUPowerWatts
		}
		if strings.TrimSpace(t.CPUModel) != "" {
			s.status.CPUModel = strings.TrimSpace(t.CPUModel)
		}
		if strings.TrimSpace(t.GPUModel) != "" {
			s.status.GPUModel = strings.TrimSpace(t.GPUModel)
		}
		s.status.BridgeOK = t.BridgeOK
		s.status.LastUpdated = time.Now().UnixMilli()
		s.mu.Unlock()

	case "settings-changed":
		var settings struct {
			RestoreBiosOnExit *bool `json:"restoreBiosOnExit"`
			DryRunWrites      *bool `json:"dryRunWrites"`
			SimulationMode    *bool `json:"simulationMode"`
		}
		if err := json.Unmarshal(msg.Payload, &settings); err != nil {
			return
		}
		s.mu.Lock()
		if settings.RestoreBiosOnExit != nil {
			s.status.Safety.RestoreBiosOnExit = *settings.RestoreBiosOnExit
		}
		if settings.DryRunWrites != nil {
			s.status.Safety.DryRunWrites = *settings.DryRunWrites
		}
		if settings.SimulationMode != nil {
			s.status.Safety.SimulationMode = *settings.SimulationMode
			s.reconcileHardwareModeLocked()
		}
		s.mu.Unlock()
		s.emitStatusEvent()
	}
}

func (s *OmenServer) handleRequest(msg sidecarEnvelope) bool {
	if msg.Method == "ping" {
		_ = s.writeEnvelope(sidecarEnvelope{
			Type:    "response",
			ID:      msg.ID,
			OK:      true,
			Payload: json.RawMessage(`{"pong":true}`),
		})
		return false
	}

	if msg.Method == "prepare-suspend" || msg.Method == "shutdown" {
		s.mu.Lock()
		shouldRestore := s.status.Safety.RestoreBiosOnExit && s.status.ControlActive
		if shouldRestore {
			s.restoreAutoLocked()
		}
		s.mu.Unlock()
		_ = s.writeEnvelope(sidecarEnvelope{
			Type:    "response",
			ID:      msg.ID,
			OK:      true,
			Payload: json.RawMessage(`{"restored":true}`),
		})
		return true
	}

	snap, err := s.dispatchMethod(msg.Method, msg.Payload)
	if err != nil {
		_ = s.writeEnvelope(sidecarEnvelope{
			Type:  "response",
			ID:    msg.ID,
			OK:    false,
			Error: err.Error(),
		})
		return false
	}
	raw, _ := json.Marshal(snap)
	_ = s.writeEnvelope(sidecarEnvelope{
		Type:    "response",
		ID:      msg.ID,
		OK:      true,
		Payload: raw,
	})
	return false
}

func (s *OmenServer) dispatchMethod(method string, payload json.RawMessage) (OmenStatus, error) {
	if len(payload) == 0 {
		payload = json.RawMessage(`{}`)
	}

	switch method {
	case "get-status":
		s.mu.Lock()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "refresh-hardware":
		probe := s.hw.Probe()
		s.mu.Lock()
		s.status.WMIProbe = probe
		s.reconcileHardwareModeLocked()
		if s.status.HardwareMode == "live" {
			s.status.CPULevel = probe.CPULevel
			s.status.GPULevel = probe.GPULevel
			if probe.CPULevel > 0 {
				s.status.CPURPM = probe.CPULevel * 100
			}
			if probe.GPULevel > 0 {
				s.status.GPURPM = probe.GPULevel * 100
			}
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-thermal-mode":
		var req struct {
			Mode string `json:"mode"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
		var biosMode byte
		switch req.Mode {
		case "quiet":
			biosMode = 0x03
		case "balanced":
			biosMode = 0x30
		case "performance":
			biosMode = 0x31
		case "master":
			biosMode = 0x31
		default:
			return OmenStatus{}, fmt.Errorf("不支持的散热模式: %s", req.Mode)
		}

		s.mu.Lock()
		s.status.MaxFan = false
		_ = s.writeCommandLocked("set-thermal-mode", cmdSetFanMode, []byte{0xFF, biosMode, 0x00, 0x00})
		s.status.ThermalMode = req.Mode
		if req.Mode == "master" {
			if s.status.ControlMode == "bios-auto" {
				s.status.ControlMode = "curve"
			}
			s.applyActiveControlLocked(true)
		} else {
			if s.status.ControlActive {
				_ = s.writeCommandLocked("release-fan-levels", cmdSetFanLevel, []byte{0, 0, 0, 0})
			}
			s.status.ControlMode = "bios-auto"
			s.status.ControlActive = false
			s.lastSentCPU = 0
			s.lastSentGPU = 0
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-control-mode":
		var req struct {
			Mode string `json:"mode"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
		if req.Mode != "bios-auto" && req.Mode != "curve" && req.Mode != "manual" {
			return OmenStatus{}, fmt.Errorf("不支持的控温策略: %s", req.Mode)
		}
		s.mu.Lock()
		s.status.MaxFan = false
		s.status.ControlMode = req.Mode
		if req.Mode == "bios-auto" {
			s.restoreAutoLocked()
		} else {
			if s.status.ThermalMode != "master" {
				_ = s.writeCommandLocked("enable-master-mode", cmdSetFanMode, []byte{0xFF, 0x31, 0x00, 0x00})
				s.status.ThermalMode = "master"
			}
			s.applyActiveControlLocked(true)
		}
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-max-fan":
		var req struct {
			Enabled bool `json:"enabled"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		s.status.MaxFan = req.Enabled
		val := byte(0)
		if req.Enabled {
			val = 1
		}
		_ = s.writeCommandLocked("set-max-fan", cmdSetMaxFan, []byte{val, 0x00, 0x00, 0x00})
		if req.Enabled {
			s.status.ControlActive = true
			if s.status.HardwareMode == "preview" || s.status.Safety.DryRunWrites {
				s.status.CPURPM = s.status.MaxFanRPM
				s.status.GPURPM = s.status.MaxFanRPM
				s.status.CPULevel = s.status.MaxFanRPM / 100
				s.status.GPULevel = s.status.MaxFanRPM / 100
			}
		} else if s.status.ControlMode != "bios-auto" {
			s.applyActiveControlLocked(true)
		} else {
			s.status.ControlActive = false
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-manual-fan":
		var req ManualTargets
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		s.status.MaxFan = false
		s.status.Manual = ManualTargets{
			CPURPM: clampInt(req.CPURPM, s.status.MinFanRPM, s.status.MaxFanRPM),
			GPURPM: clampInt(req.GPURPM, s.status.MinFanRPM, s.status.MaxFanRPM),
			Linked: req.Linked,
		}
		if req.Linked {
			s.status.Manual.GPURPM = s.status.Manual.CPURPM
		}
		s.status.ControlMode = "manual"
		if s.status.ThermalMode != "master" {
			_ = s.writeCommandLocked("enable-master-mode", cmdSetFanMode, []byte{0xFF, 0x31, 0x00, 0x00})
			s.status.ThermalMode = "master"
		}
		s.applyActiveControlLocked(true)
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-fan-curve":
		var req struct {
			Target string   `json:"target"`
			Curve  FanCurve `json:"curve"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		norm := NormalizeCurve(req.Curve, s.status.MinFanRPM, s.status.MaxFanRPM)
		switch strings.ToLower(strings.TrimSpace(req.Target)) {
		case "cpu":
			s.status.Curves.CPU = norm
		case "gpu":
			s.status.Curves.GPU = norm
		default:
			s.mu.Unlock()
			return OmenStatus{}, fmt.Errorf("无效的风扇曲线目标: %s", req.Target)
		}
		if s.status.ControlMode == "curve" {
			s.applyActiveControlLocked(true)
		}
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "reset-fan-curve":
		var req struct {
			Target string `json:"target"`
			Preset string `json:"preset"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		preset := DefaultCurvePreset(req.Preset, s.status.MinFanRPM, s.status.MaxFanRPM)
		switch strings.ToLower(strings.TrimSpace(req.Target)) {
		case "cpu":
			s.status.Curves.CPU = preset
		case "gpu":
			s.status.Curves.GPU = preset
		case "both", "":
			s.status.Curves.CPU = preset
			s.status.Curves.GPU = preset
		default:
			s.mu.Unlock()
			return OmenStatus{}, fmt.Errorf("无效的风扇曲线目标: %s", req.Target)
		}
		if s.status.ControlMode == "curve" {
			s.applyActiveControlLocked(true)
		}
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "restore-auto":
		s.mu.Lock()
		s.restoreAutoLocked()
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-safety-options":
		var req SafetyOptions
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		s.status.Safety = req
		s.reconcileHardwareModeLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	default:
		return OmenStatus{}, fmt.Errorf("不支持的控制方法: %s", method)
	}
}

func (s *OmenServer) reconcileHardwareModeLocked() {
	if s.status.WMIProbe.Supported && !s.status.Safety.SimulationMode {
		s.status.HardwareMode = "live"
		s.status.DeviceName = "HP OMEN WMI"
	} else {
		s.status.HardwareMode = "preview"
		if s.status.WMIProbe.Supported {
			s.status.DeviceName = "HP OMEN (模拟预览)"
		} else {
			s.status.DeviceName = "HP OMEN (兼容性预览)"
		}
	}
}

func (s *OmenServer) controlLoop(stop <-chan struct{}) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-stop:
			return
		case <-ticker.C:
			s.stepTick()
		}
	}
}

func (s *OmenServer) stepTick() {
	s.mu.Lock()
	prevCPURPM := s.status.CPURPM
	prevGPURPM := s.status.GPURPM
	prevCPUTemp := s.status.CPUTemp
	prevGPUTemp := s.status.GPUTemp
	prevActive := s.status.ControlActive

	if s.status.MaxFan {
		// Max fan active: refresh telemetry only.
		s.refreshSimulatedOrLiveTelemetryLocked()
	} else if s.status.ControlMode == "curve" && s.status.ThermalMode == "master" {
		s.applyActiveControlLocked(false)
	} else {
		s.refreshSimulatedOrLiveTelemetryLocked()
	}
	s.status.LastUpdated = time.Now().UnixMilli()
	changed := prevCPURPM != s.status.CPURPM ||
		prevGPURPM != s.status.GPURPM ||
		prevCPUTemp != s.status.CPUTemp ||
		prevGPUTemp != s.status.GPUTemp ||
		prevActive != s.status.ControlActive
	s.mu.Unlock()

	if changed {
		s.emitStatusEvent()
	}
}

func (s *OmenServer) refreshSimulatedOrLiveTelemetryLocked() {
	if s.status.HardwareMode == "live" && !s.status.Safety.DryRunWrites {
		res := s.hw.Invoke(cmdCurrentLevel, []byte{0, 0, 0, 0})
		if res.OK && len(res.Data) >= 2 {
			s.status.CPULevel = int(res.Data[0])
			s.status.GPULevel = int(res.Data[1])
			s.status.CPURPM = s.status.CPULevel * 100
			s.status.GPURPM = s.status.GPULevel * 100
		}
		return
	}
	if !s.status.ControlActive {
		// Smooth mock BIOS curve when in preview mode.
		baseCPU := EvaluateCurveRPM(DefaultCurvePreset(s.status.ThermalMode, s.status.MinFanRPM, s.status.MaxFanRPM), s.status.CPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM)
		baseGPU := EvaluateCurveRPM(DefaultCurvePreset(s.status.ThermalMode, s.status.MinFanRPM, s.status.MaxFanRPM), s.status.GPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM)
		s.status.CPURPM = baseCPU
		s.status.GPURPM = baseGPU
		s.status.CPULevel = baseCPU / 100
		s.status.GPULevel = baseGPU / 100
	}
}

func (s *OmenServer) applyActiveControlLocked(force bool) {
	now := time.Now()
	var targetCPU, targetGPU int
	switch s.status.ControlMode {
	case "manual":
		targetCPU = s.status.Manual.CPURPM
		targetGPU = s.status.Manual.GPURPM
	case "curve":
		targetCPU = StepCurveTarget(&s.cpuSmooth, s.status.Curves.CPU, s.status.CPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM, now)
		targetGPU = StepCurveTarget(&s.gpuSmooth, s.status.Curves.GPU, s.status.GPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM, now)
	default:
		return
	}

	minLvl := maxInt(safeDefaultMinLevel, s.status.MinFanRPM/100)
	maxLvl := maxInt(minLvl+1, s.status.MaxFanRPM/100)
	cpuLvl := clampInt(int(math.Round(float64(targetCPU)/100.0)), minLvl, maxLvl)
	gpuLvl := clampInt(int(math.Round(float64(targetGPU)/100.0)), minLvl, maxLvl)

	if force || cpuLvl != s.lastSentCPU || gpuLvl != s.lastSentGPU {
		_ = s.writeCommandLocked("set-fan-level", cmdSetFanLevel, []byte{byte(cpuLvl), byte(gpuLvl), 0x00, 0x00})
		s.lastSentCPU = cpuLvl
		s.lastSentGPU = gpuLvl
	}
	s.status.ControlActive = true
	s.status.CPULevel = cpuLvl
	s.status.GPULevel = gpuLvl
	s.status.CPURPM = cpuLvl * 100
	s.status.GPURPM = gpuLvl * 100
	s.status.LastUpdated = now.UnixMilli()
}

func (s *OmenServer) restoreAutoLocked() {
	if s.status.MaxFan {
		_ = s.writeCommandLocked("disable-max-fan", cmdSetMaxFan, []byte{0x00, 0x00, 0x00, 0x00})
		s.status.MaxFan = false
	}
	_ = s.writeCommandLocked("restore-fan-auto", cmdSetFanLevel, []byte{0x00, 0x00, 0x00, 0x00})
	_ = s.writeCommandLocked("restore-balanced-mode", cmdSetFanMode, []byte{0xFF, 0x30, 0x00, 0x00})
	s.status.ControlMode = "bios-auto"
	s.status.ThermalMode = "balanced"
	s.status.ControlActive = false
	s.lastSentCPU = 0
	s.lastSentGPU = 0
	s.refreshSimulatedOrLiveTelemetryLocked()
	s.status.LastUpdated = time.Now().UnixMilli()
}

func (s *OmenServer) writeCommandLocked(op string, commandType uint32, payload []byte) bool {
	simulated := s.status.HardwareMode != "live"
	dryRun := s.status.Safety.DryRunWrites
	entry := CommandTraceEntry{
		Timestamp:   time.Now().UnixMilli(),
		Operation:   op,
		CommandType: fmt.Sprintf("0x%02X", commandType),
		PayloadHex:  formatHex(payload),
		Simulated:   simulated,
		DryRun:      dryRun,
		OK:          true,
		Message:     "simulated",
	}

	if !simulated && !dryRun {
		res := s.hw.Invoke(commandType, payload)
		entry.OK = res.OK
		entry.Message = res.Message
		if res.BiosReturnCode != 0 {
			entry.BiosReturnCode = fmt.Sprintf("0x%02X", res.BiosReturnCode)
		}
	} else if dryRun {
		entry.Message = "dry-run (no hardware write)"
	} else {
		entry.Message = "preview simulation"
	}

	logs := append([]CommandTraceEntry{entry}, s.status.CommandLogs...)
	if len(logs) > maxCommandLogs {
		logs = logs[:maxCommandLogs]
	}
	s.status.CommandLogs = logs
	return entry.OK
}

func (s *OmenServer) snapshotLocked() OmenStatus {
	copyStatus := s.status
	copyStatus.Curves.CPU.Points = append([]CurvePoint(nil), s.status.Curves.CPU.Points...)
	copyStatus.Curves.GPU.Points = append([]CurvePoint(nil), s.status.Curves.GPU.Points...)
	copyStatus.WMIProbe.FanTypes = append([]FanTypeDescriptor(nil), s.status.WMIProbe.FanTypes...)
	copyStatus.CommandLogs = append([]CommandTraceEntry(nil), s.status.CommandLogs...)
	return copyStatus
}

func (s *OmenServer) stateFilePath() string {
	if strings.TrimSpace(s.dataDir) == "" {
		return ""
	}
	return filepath.Join(s.dataDir, "omen-state.json")
}

func (s *OmenServer) loadPersistedState() {
	path := s.stateFilePath()
	if path == "" {
		return
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return
	}
	var st persistedState
	if err := json.Unmarshal(raw, &st); err != nil {
		return
	}
	if st.ThermalMode != "" {
		s.status.ThermalMode = st.ThermalMode
	}
	if st.ControlMode == "bios-auto" || st.ControlMode == "curve" || st.ControlMode == "manual" {
		s.status.ControlMode = st.ControlMode
	}
	if st.Manual.CPURPM > 0 {
		s.status.Manual.CPURPM = clampInt(st.Manual.CPURPM, s.status.MinFanRPM, s.status.MaxFanRPM)
	}
	if st.Manual.GPURPM > 0 {
		s.status.Manual.GPURPM = clampInt(st.Manual.GPURPM, s.status.MinFanRPM, s.status.MaxFanRPM)
	}
	s.status.Manual.Linked = st.Manual.Linked
	if len(st.Curves.CPU.Points) >= 2 {
		s.status.Curves.CPU = NormalizeCurve(st.Curves.CPU, s.status.MinFanRPM, s.status.MaxFanRPM)
	}
	if len(st.Curves.GPU.Points) >= 2 {
		s.status.Curves.GPU = NormalizeCurve(st.Curves.GPU, s.status.MinFanRPM, s.status.MaxFanRPM)
	}
}

func (s *OmenServer) savePersistedStateLocked() {
	path := s.stateFilePath()
	if path == "" {
		return
	}
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	st := persistedState{
		ThermalMode: s.status.ThermalMode,
		ControlMode: s.status.ControlMode,
		Manual:      s.status.Manual,
		Curves:      s.status.Curves,
	}
	data, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".omen-*.tmp")
	if err != nil {
		return
	}
	tmpPath := tmp.Name()
	_, _ = tmp.Write(data)
	_ = tmp.Close()
	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
	}
}

func formatHex(data []byte) string {
	parts := make([]string, len(data))
	for i, b := range data {
		parts[i] = fmt.Sprintf("%02X", b)
	}
	return strings.Join(parts, "-")
}

func clampInt(v, minVal, maxVal int) int {
	if v < minVal {
		return minVal
	}
	if v > maxVal {
		return maxVal
	}
	return v
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func main() {
	dataDir := strings.TrimSpace(os.Getenv("FANCONTROL_PLUGIN_DATA_DIR"))
	server := NewOmenServer(realHardware{}, dataDir, os.Stdout)
	if err := server.Run(os.Stdin); err != nil {
		fmt.Fprintf(os.Stderr, "omen-fan sidecar exited with error: %v\n", err)
		os.Exit(1)
	}
}
