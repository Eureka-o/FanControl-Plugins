package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	pluginID        = "omen-fan"
	pluginVersion   = "1.1.0"
	protocolVersion = 1

	biosCmdDefault uint32 = 0x20008
	biosCmdLegacy  uint32 = 0x00001

	cmdFanState        uint32 = 0x10
	cmdSetFanMode      uint32 = 0x1A
	cmdGetGpuPower     uint32 = 0x21
	cmdSetGpuPower     uint32 = 0x22
	cmdGetTemp         uint32 = 0x23
	cmdBatteryCare     uint32 = 0x24
	cmdGetMaxFan       uint32 = 0x26
	cmdSetMaxFan       uint32 = 0x27
	cmdSetCpuPower     uint32 = 0x29
	cmdCurrentLevel    uint32 = 0x2D
	cmdSetFanLevel     uint32 = 0x2E
	cmdGetOverdrive    uint32 = 0x35
	cmdSetOverdrive    uint32 = 0x36
	cmdCurrentLevelV2  uint32 = 0x37
	cmdGetFanRPM       uint32 = 0x38
	cmdLegacyGetAdp    uint32 = 0x0F
	cmdLegacyGetGpuMux uint32 = 0x52

	safeDefaultMinLevel = 8
	safeDefaultMaxLevel = 55
	cpuMinWatts         = 15
	cpuMaxWatts         = 180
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
	ExtremeModeSupport   bool                `json:"extremeModeSupport"`
	ExtremeModeUnlock    bool                `json:"extremeModeUnlock"`
	TwoBytePL4Support    bool                `json:"twoBytePL4Support"`
	GpuModeSwitch        byte                `json:"gpuModeSwitch,omitempty"`
	DefaultConcurrentTdp int                 `json:"defaultConcurrentTdp,omitempty"`
	IrSensorSupport      bool                `json:"irSensorSupport"`
	OCPActive            bool                `json:"ocpActive"`
	OTPActive            bool                `json:"otpActive"`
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

type OGHSnapshot struct {
	Installed           bool     `json:"installed"`
	Running             bool     `json:"running"`
	Services            []string `json:"services"`
	Processes           []string `json:"processes"`
	ExternalTuningTools []string `json:"externalTuningTools"`
}

type OGHCompatState struct {
	Mode                string   `json:"mode"` // coexist | observe | takeover
	Installed           bool     `json:"installed"`
	Running             bool     `json:"running"`
	Services            []string `json:"services"`
	Processes           []string `json:"processes"`
	ExternalTuningTools []string `json:"externalTuningTools"`
	OverrideDetected    bool     `json:"overrideDetected"`
	OverrideCount       int      `json:"overrideCount"`
	LastOverrideMessage string   `json:"lastOverrideMessage,omitempty"`
	PollIntervalMs      int      `json:"pollIntervalMs"`
}

type GpuPowerState struct {
	Supported bool   `json:"supported"`
	Level     string `json:"level"` // minimum | medium | maximum
	CustomTGP bool   `json:"customTgp"`
	PPABLevel int    `json:"ppabLevel"`
	DState    int    `json:"dState"`
	Verified  bool   `json:"verified"`
}

type CpuPowerState struct {
	Supported            bool `json:"supported"`
	Applied              bool `json:"applied"`
	PL1Watts             int  `json:"pl1Watts"`
	PL2Watts             int  `json:"pl2Watts"`
	MinWatts             int  `json:"minWatts"`
	MaxWatts             int  `json:"maxWatts"`
	DefaultConcurrentTdp int  `json:"defaultConcurrentTdp,omitempty"`
}

type ToggleFeatureState struct {
	Supported bool `json:"supported"`
	Enabled   bool `json:"enabled"`
}

type HardwareControlState struct {
	GpuPower              GpuPowerState      `json:"gpuPower"`
	CpuPower              CpuPowerState      `json:"cpuPower"`
	BatteryCare           ToggleFeatureState `json:"batteryCare"`
	DisplayOverdrive      ToggleFeatureState `json:"displayOverdrive"`
	GpuMuxMode            string             `json:"gpuMuxMode"` // hybrid | discrete | optimus | unknown
	AdapterConnectedWatts int                `json:"adapterConnectedWatts,omitempty"`
	AdapterStatus         string             `json:"adapterStatus"` // ok | low | unknown
	ChassisTemp           float64            `json:"chassisTemp,omitempty"`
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

type CoolerSnapshot struct {
	Connected bool   `json:"connected"`
	RPM       int    `json:"rpm"`
	SpeedUnit string `json:"speedUnit,omitempty"`
	UpdatedAt int64  `json:"updatedAt,omitempty"`
}

type AcousticPoint struct {
	RPM     int     `json:"rpm"`
	NoiseDb float64 `json:"noiseDb"`
}

type AcousticLUT struct {
	AmbientDb    float64         `json:"ambientDb"`
	LaptopPoints []AcousticPoint `json:"laptopPoints"`
	CoolerPoints []AcousticPoint `json:"coolerPoints"`
	UpdatedAt    int64           `json:"updatedAt"`
	Source       string          `json:"source"`
}

type JointLearningConfig struct {
	Enabled             bool    `json:"enabled"`
	LaptopWeight        int     `json:"laptopWeight"`
	MaxDeltaRPM         int     `json:"maxDeltaRpm"`
	NoiseOffsetDb       float64 `json:"noiseOffsetDb"`
	FollowCooler        bool    `json:"followCooler"`
	Mode                string  `json:"mode"`
	ExternalHookBiasRPM int     `json:"externalHookBiasRpm"`
	ProtocolVersion     int     `json:"protocolVersion"`
}

type JointLearningStatus struct {
	Active             bool    `json:"active"`
	CoolerNoiseDb      float64 `json:"coolerNoiseDb"`
	LaptopNoiseDb      float64 `json:"laptopNoiseDb"`
	NoiseDiffDb        float64 `json:"noiseDiffDb"`
	NoiseMatchedRPM    int     `json:"noiseMatchedRpm"`
	AppliedDeltaCPU    int     `json:"appliedDeltaCpu"`
	AppliedDeltaGPU    int     `json:"appliedDeltaGpu"`
	EffectiveTargetCPU int     `json:"effectiveTargetCpu"`
	EffectiveTargetGPU int     `json:"effectiveTargetGpu"`
	Reason             string  `json:"reason"`
}

type OmenStatus struct {
	PluginVersion    string               `json:"pluginVersion"`
	HardwareMode     string               `json:"hardwareMode"` // "live" | "preview"
	WMIProbe         WMIProbeResult       `json:"wmiProbe"`
	OGHCompat        OGHCompatState       `json:"oghCompat"`
	HardwareControls HardwareControlState `json:"hardwareControls"`
	DeviceName       string               `json:"deviceName"`
	CPUModel         string               `json:"cpuModel"`
	GPUModel         string               `json:"gpuModel"`
	CPUTemp          float64              `json:"cpuTemp"`
	GPUTemp          float64              `json:"gpuTemp"`
	CPUPowerWatts    float64              `json:"cpuPowerWatts"`
	GPUPowerWatts    float64              `json:"gpuPowerWatts"`
	BridgeOK         bool                 `json:"bridgeOk"`
	CPURPM           int                  `json:"cpuRpm"`
	GPURPM           int                  `json:"gpuRpm"`
	CPULevel         int                  `json:"cpuLevel"`
	GPULevel         int                  `json:"gpuLevel"`
	MinFanRPM        int                  `json:"minFanRpm"`
	MaxFanRPM        int                  `json:"maxFanRpm"`
	ThermalMode      string               `json:"thermalMode"` // quiet | balanced | performance | master
	ControlMode      string               `json:"controlMode"` // bios-auto | curve | manual
	MaxFan           bool                 `json:"maxFan"`
	ControlActive    bool                 `json:"controlActive"`
	RPMEstimated     bool                 `json:"rpmEstimated"`
	Manual           ManualTargets        `json:"manual"`
	Curves           DualFanCurves        `json:"curves"`
	Cooler           CoolerSnapshot       `json:"cooler"`
	AcousticLUT      AcousticLUT          `json:"acousticLut"`
	JointConfig      JointLearningConfig  `json:"jointConfig"`
	JointStatus      JointLearningStatus  `json:"jointStatus"`
	Safety           SafetyOptions        `json:"safety"`
	CommandLogs      []CommandTraceEntry  `json:"commandLogs"`
	LastUpdated      int64                `json:"lastUpdated"`
}

type persistedState struct {
	OGHCompatMode string               `json:"oghCompatMode,omitempty"`
	ThermalMode   string               `json:"thermalMode"`
	ControlMode   string               `json:"controlMode"`
	Manual        ManualTargets        `json:"manual"`
	Curves        DualFanCurves        `json:"curves"`
	AcousticLUT   *AcousticLUT         `json:"acousticLut,omitempty"`
	JointConfig   *JointLearningConfig `json:"jointConfig,omitempty"`
	CpuPower      *struct {
		PL1Watts int `json:"pl1Watts"`
		PL2Watts int `json:"pl2Watts"`
	} `json:"cpuPower,omitempty"`
}

type HardwareInterface interface {
	Probe() WMIProbeResult
	Invoke(commandType uint32, payload []byte) WMICommandResult
	InvokeEx(command, commandType uint32, payload []byte) WMICommandResult
	DetectOGH() OGHSnapshot
}

type realHardware struct{}

func (realHardware) Probe() WMIProbeResult {
	return ProbeHardware()
}

func (realHardware) Invoke(commandType uint32, payload []byte) WMICommandResult {
	return InvokeBIOSCommand(commandType, payload)
}

func (realHardware) InvokeEx(command, commandType uint32, payload []byte) WMICommandResult {
	return InvokeBIOSCommandEx(command, commandType, payload)
}

func (realHardware) DetectOGH() OGHSnapshot {
	return DetectOGHEnvironment()
}

func parseWMIProbeBuffers(design, fanState, fanType, levels, table []byte) WMIProbeResult {
	out := WMIProbeResult{
		FanCount:    2,
		FanTypes:    []FanTypeDescriptor{},
		MaxCPULevel: safeDefaultMaxLevel,
		MaxGPULevel: safeDefaultMaxLevel,
	}
	if len(design) >= 5 {
		out.AdapterWatts = int(design[0]) | (int(design[1]) << 8)
		out.ThermalPolicyVersion = int(design[3])
		out.SwFanControl = (design[4] & 0x01) != 0
		out.ExtremeModeSupport = (design[4] & 0x02) != 0
		out.ExtremeModeUnlock = (design[4] & 0x04) != 0
		out.TwoBytePL4Support = (design[4] & 0x10) != 0
	}
	if len(design) > 7 {
		out.GpuModeSwitch = design[7]
	}
	if len(design) > 8 {
		out.DefaultConcurrentTdp = int(design[8])
	}
	if len(design) > 10 {
		out.IrSensorSupport = (design[10] & 0x01) != 0
	}
	if len(fanState) >= 1 && fanState[0] > 0 && fanState[0] <= 4 {
		out.FanCount = int(fanState[0])
	}
	if len(fanState) >= 2 {
		out.OCPActive = (fanState[1] & 0x01) != 0
		out.OTPActive = (fanState[1] & 0x02) != 0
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

	mu                sync.Mutex
	status            OmenStatus
	cpuSmooth         CurveSmoothingState
	gpuSmooth         CurveSmoothingState
	lastSentCPU       int
	lastSentGPU       int
	lastFanWriteAt    time.Time
	lastTelemetryAt   time.Time
	lastChassisTempAt time.Time
	lastOGHScanAt     time.Time
	overrideStreak    int
	maxDropStreak     int
	probePrevSaved    bool
	probePrevControl  string
	probePrevThermal  string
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
	s.refreshOGHLocked()
	s.loadPersistedState()
	s.reconcilePollIntervalLocked()

	// Avoid snatching WMI control at startup while OMEN Gaming Hub is actively running.
	if s.status.OGHCompat.Running && (s.status.OGHCompat.Mode == "observe" || s.status.OGHCompat.Mode == "coexist") {
		s.status.ControlMode = "bios-auto"
		s.status.ControlActive = false
		if s.status.ThermalMode == "master" {
			s.status.ThermalMode = "balanced"
		}
	}

	s.probeExtendedFeaturesLocked()
	_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
	return s
}

func initialStatusFromProbe(probe WMIProbeResult) OmenStatus {
	if probe.FanTypes == nil {
		probe.FanTypes = []FanTypeDescriptor{}
	}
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
		OGHCompat: OGHCompatState{
			Mode:                "coexist",
			Services:            []string{},
			Processes:           []string{},
			ExternalTuningTools: []string{},
			PollIntervalMs:      1000,
		},
		HardwareControls: HardwareControlState{
			GpuPower: GpuPowerState{
				Level: "medium",
			},
			CpuPower: CpuPowerState{
				PL1Watts:             55,
				PL2Watts:             75,
				MinWatts:             cpuMinWatts,
				MaxWatts:             cpuMaxWatts,
				DefaultConcurrentTdp: probe.DefaultConcurrentTdp,
			},
			GpuMuxMode:    "unknown",
			AdapterStatus: "unknown",
		},
		DeviceName:   deviceName,
		CPUModel:     "Host CPU",
		GPUModel:     "Host GPU",
		CPUTemp:      52,
		GPUTemp:      47,
		CPURPM:       cpuRPM,
		GPURPM:       gpuRPM,
		CPULevel:     cpuRPM / 100,
		GPULevel:     gpuRPM / 100,
		MinFanRPM:    minRPM,
		MaxFanRPM:    maxRPM,
		ThermalMode:  "balanced",
		ControlMode:  "bios-auto",
		RPMEstimated: true,
		Manual: ManualTargets{
			CPURPM: clampInt(2800, minRPM, maxRPM),
			GPURPM: clampInt(2600, minRPM, maxRPM),
			Linked: true,
		},
		Curves: DualFanCurves{
			CPU: DefaultCurvePreset("balanced", minRPM, maxRPM),
			GPU: DefaultCurvePreset("balanced", minRPM, maxRPM),
		},
		AcousticLUT: DefaultAcousticLUT(minRPM, maxRPM),
		JointConfig: JointLearningConfig{
			Enabled:         false,
			LaptopWeight:    50,
			MaxDeltaRPM:     1200,
			NoiseOffsetDb:   0,
			FollowCooler:    true,
			Mode:            "noise-match",
			ProtocolVersion: 1,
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
	supported := true
	if err := s.writeEnvelope(sidecarEnvelope{
		Type:            "hello",
		ProtocolVersion: protocolVersion,
		PluginID:        pluginID,
		Version:         pluginVersion,
		Supported:       &supported,
		Capabilities:    []string{"status", "fan-control", "fan-telemetry", "system-telemetry", "power-control"},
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

	case "fan-data":
		var f struct {
			Connected bool   `json:"connected"`
			RPM       int    `json:"rpm"`
			SpeedUnit string `json:"speedUnit"`
		}
		if err := json.Unmarshal(msg.Payload, &f); err != nil {
			return
		}
		s.mu.Lock()
		prevConn := s.status.Cooler.Connected
		prevRPM := s.status.Cooler.RPM
		s.status.Cooler = CoolerSnapshot{
			Connected: f.Connected,
			RPM:       f.RPM,
			SpeedUnit: strings.TrimSpace(f.SpeedUnit),
			UpdatedAt: time.Now().UnixMilli(),
		}
		_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		if s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.JointConfig.FollowCooler && s.status.OGHCompat.Mode != "observe" {
			if absInt(prevRPM-f.RPM) >= 50 || prevConn != f.Connected {
				s.applyActiveControlLocked(false)
			}
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		s.mu.Unlock()
		if prevConn != f.Connected || absInt(prevRPM-f.RPM) >= 50 {
			s.emitStatusEvent()
		}

	case "device-disconnected":
		s.mu.Lock()
		wasConn := s.status.Cooler.Connected
		s.status.Cooler.Connected = false
		s.status.Cooler.RPM = 0
		s.status.Cooler.UpdatedAt = time.Now().UnixMilli()
		_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		if wasConn && s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		s.mu.Unlock()
		if wasConn {
			s.emitStatusEvent()
		}

	case "settings-changed":
		var settings struct {
			OGHCompatMode     *string `json:"oghCompatMode"`
			RestoreBiosOnExit *bool   `json:"restoreBiosOnExit"`
			DryRunWrites      *bool   `json:"dryRunWrites"`
			SimulationMode    *bool   `json:"simulationMode"`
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
			s.probeExtendedFeaturesLocked()
		}
		if settings.OGHCompatMode != nil {
			_ = s.applyOGHModeLocked(*settings.OGHCompatMode)
		}
		s.savePersistedStateLocked()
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
		shouldRestore := s.status.Safety.RestoreBiosOnExit && (s.status.ControlActive || s.status.MaxFan) && s.status.OGHCompat.Mode != "observe"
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

func normalizeOGHMode(mode string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "coexist", "observe", "takeover":
		return strings.ToLower(strings.TrimSpace(mode)), true
	default:
		return "", false
	}
}

func thermalModeByte(mode string, policyVersion int) (byte, bool) {
	if policyVersion <= 0 {
		switch mode {
		case "quiet":
			return 0x03, true
		case "balanced":
			return 0x00, true
		case "performance", "master":
			return 0x01, true
		default:
			return 0, false
		}
	}
	switch mode {
	case "quiet":
		return 0x50, true
	case "balanced":
		return 0x30, true
	case "performance", "master":
		return 0x31, true
	default:
		return 0, false
	}
}

func (s *OmenServer) requireWritableLocked() error {
	if s.status.OGHCompat.Mode == "observe" {
		return fmt.Errorf("当前处于仅监测模式（由 OMEN Gaming Hub 控制硬件），请先切换为智能共存或积极接管模式")
	}
	return nil
}

func (s *OmenServer) releaseMaxFanIfActiveLocked() {
	if !s.status.MaxFan {
		return
	}
	_ = s.writeCommandLocked("disable-max-fan", cmdSetMaxFan, []byte{0x00, 0x00, 0x00, 0x00})
	s.status.MaxFan = false
	s.maxDropStreak = 0
}

func (s *OmenServer) applyOGHModeLocked(rawMode string) error {
	next, ok := normalizeOGHMode(rawMode)
	if !ok {
		return fmt.Errorf("不支持的 OGH 兼容模式: %s", rawMode)
	}
	s.status.OGHCompat.Mode = next
	if next != "coexist" {
		s.status.OGHCompat.OverrideDetected = false
		s.status.OGHCompat.LastOverrideMessage = ""
		s.overrideStreak = 0
	}
	if next == "observe" && (s.status.ControlActive || s.status.MaxFan || s.status.ControlMode != "bios-auto") {
		s.restoreAutoLocked()
	}
	s.reconcilePollIntervalLocked()
	s.status.LastUpdated = time.Now().UnixMilli()
	return nil
}

func (s *OmenServer) reconcilePollIntervalLocked() {
	if s.status.OGHCompat.Running && s.status.OGHCompat.Mode == "coexist" {
		s.status.OGHCompat.PollIntervalMs = 2500
	} else {
		s.status.OGHCompat.PollIntervalMs = 1000
	}
}

func (s *OmenServer) refreshOGHLocked() {
	snap := s.hw.DetectOGH()
	s.status.OGHCompat.Installed = snap.Installed
	s.status.OGHCompat.Running = snap.Running
	s.status.OGHCompat.Services = append([]string{}, snap.Services...)
	s.status.OGHCompat.Processes = append([]string{}, snap.Processes...)
	s.status.OGHCompat.ExternalTuningTools = append([]string{}, snap.ExternalTuningTools...)
	s.lastOGHScanAt = time.Now()
	s.reconcilePollIntervalLocked()
}

func (s *OmenServer) probeExtendedFeaturesLocked() {
	if s.status.HardwareMode == "preview" {
		s.status.HardwareControls = HardwareControlState{
			GpuPower: GpuPowerState{
				Supported: true,
				Level:     s.status.HardwareControls.GpuPower.Level,
				CustomTGP: true,
				PPABLevel: 1,
				DState:    1,
				Verified:  true,
			},
			CpuPower: CpuPowerState{
				Supported:            true,
				Applied:              s.status.HardwareControls.CpuPower.Applied,
				PL1Watts:             clampInt(s.status.HardwareControls.CpuPower.PL1Watts, cpuMinWatts, cpuMaxWatts),
				PL2Watts:             clampInt(s.status.HardwareControls.CpuPower.PL2Watts, cpuMinWatts, cpuMaxWatts),
				MinWatts:             cpuMinWatts,
				MaxWatts:             cpuMaxWatts,
				DefaultConcurrentTdp: maxInt(80, s.status.WMIProbe.DefaultConcurrentTdp),
			},
			BatteryCare: ToggleFeatureState{
				Supported: true,
				Enabled:   s.status.HardwareControls.BatteryCare.Enabled,
			},
			DisplayOverdrive: ToggleFeatureState{
				Supported: true,
				Enabled:   s.status.HardwareControls.DisplayOverdrive.Enabled,
			},
			GpuMuxMode:            "hybrid",
			AdapterConnectedWatts: maxInt(230, s.status.WMIProbe.AdapterWatts),
			AdapterStatus:         "ok",
			ChassisTemp:           41,
		}
		if s.status.HardwareControls.GpuPower.Level == "" {
			s.status.HardwareControls.GpuPower.Level = "maximum"
		}
		return
	}

	// Live hardware probe (read-only WMI queries).
	zero := []byte{0, 0, 0, 0}

	if res := s.hw.InvokeEx(biosCmdDefault, cmdGetGpuPower, zero); res.OK && len(res.Data) >= 3 {
		customTGP := res.Data[0] != 0
		ppab := int(res.Data[1])
		dState := int(res.Data[2])
		lvl := "minimum"
		if customTGP && ppab > 0 {
			lvl = "maximum"
		} else if customTGP {
			lvl = "medium"
		}
		s.status.HardwareControls.GpuPower = GpuPowerState{
			Supported: true,
			Level:     lvl,
			CustomTGP: customTGP,
			PPABLevel: ppab,
			DState:    dState,
			Verified:  true,
		}
	} else {
		s.status.HardwareControls.GpuPower.Supported = false
	}

	if res := s.hw.InvokeEx(biosCmdDefault, cmdBatteryCare, zero); res.OK && len(res.Data) >= 1 && res.Data[0] <= 1 {
		s.status.HardwareControls.BatteryCare = ToggleFeatureState{
			Supported: true,
			Enabled:   res.Data[0] == 1,
		}
	} else {
		s.status.HardwareControls.BatteryCare.Supported = false
	}

	if res := s.hw.InvokeEx(biosCmdDefault, cmdGetOverdrive, zero); res.OK && len(res.Data) >= 1 && res.Data[0] <= 1 {
		s.status.HardwareControls.DisplayOverdrive = ToggleFeatureState{
			Supported: true,
			Enabled:   res.Data[0] != 0,
		}
	} else {
		s.status.HardwareControls.DisplayOverdrive.Supported = false
	}

	if res := s.hw.InvokeEx(biosCmdLegacy, cmdLegacyGetGpuMux, zero); res.OK && len(res.Data) >= 1 {
		switch res.Data[0] & 0x7F {
		case 0:
			s.status.HardwareControls.GpuMuxMode = "hybrid"
		case 1:
			s.status.HardwareControls.GpuMuxMode = "discrete"
		case 2:
			s.status.HardwareControls.GpuMuxMode = "optimus"
		default:
			s.status.HardwareControls.GpuMuxMode = "unknown"
		}
	} else {
		s.status.HardwareControls.GpuMuxMode = "unknown"
	}

	if res := s.hw.InvokeEx(biosCmdLegacy, cmdLegacyGetAdp, zero); res.OK && len(res.Data) >= 4 {
		st := int8(res.Data[0])
		if st == 0 {
			s.status.HardwareControls.AdapterStatus = "ok"
		} else if st > 0 {
			s.status.HardwareControls.AdapterStatus = "low"
		} else {
			s.status.HardwareControls.AdapterStatus = "unknown"
		}
		if res.Data[3] != 0xFF {
			s.status.HardwareControls.AdapterConnectedWatts = int(res.Data[3]) * 5
		}
	}

	if res := s.hw.InvokeEx(biosCmdDefault, cmdGetTemp, []byte{0x00, 0, 0, 0}); res.OK && len(res.Data) >= 1 && res.Data[0] > 0 && res.Data[0] < 110 {
		s.status.HardwareControls.ChassisTemp = float64(res.Data[0])
		s.lastChassisTempAt = time.Now()
	}

	s.status.HardwareControls.CpuPower.Supported = s.status.WMIProbe.SwFanControl && (s.status.WMIProbe.AdapterWatts == 0 || s.status.WMIProbe.AdapterWatts >= 150)
	s.status.HardwareControls.CpuPower.MinWatts = cpuMinWatts
	s.status.HardwareControls.CpuPower.MaxWatts = cpuMaxWatts
	s.status.HardwareControls.CpuPower.DefaultConcurrentTdp = s.status.WMIProbe.DefaultConcurrentTdp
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
		s.refreshOGHLocked()
		s.reconcileHardwareModeLocked()
		s.probeExtendedFeaturesLocked()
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

	case "refresh-ogh":
		s.mu.Lock()
		s.refreshOGHLocked()
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-ogh-mode":
		var req struct {
			Mode string `json:"mode"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		if err := s.applyOGHModeLocked(req.Mode); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		s.savePersistedStateLocked()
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

		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		biosMode, ok := thermalModeByte(req.Mode, s.status.WMIProbe.ThermalPolicyVersion)
		if !ok {
			s.mu.Unlock()
			return OmenStatus{}, fmt.Errorf("不支持的散热模式: %s", req.Mode)
		}
		s.releaseMaxFanIfActiveLocked()
		_ = s.writeCommandLocked("set-thermal-mode", cmdSetFanMode, []byte{0xFF, biosMode, 0x00, 0x00})
		s.status.ThermalMode = req.Mode
		s.status.OGHCompat.OverrideDetected = false
		s.status.OGHCompat.LastOverrideMessage = ""
		s.overrideStreak = 0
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
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		s.releaseMaxFanIfActiveLocked()
		s.status.OGHCompat.OverrideDetected = false
		s.status.OGHCompat.LastOverrideMessage = ""
		s.overrideStreak = 0
		s.status.ControlMode = req.Mode
		if req.Mode == "bios-auto" {
			s.restoreAutoLocked()
		} else {
			if s.status.ThermalMode != "master" {
				masterByte, _ := thermalModeByte("master", s.status.WMIProbe.ThermalPolicyVersion)
				_ = s.writeCommandLocked("enable-master-mode", cmdSetFanMode, []byte{0xFF, masterByte, 0x00, 0x00})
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
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		s.status.MaxFan = req.Enabled
		s.maxDropStreak = 0
		val := byte(0)
		if req.Enabled {
			val = 1
		}
		_ = s.writeCommandLocked("set-max-fan", cmdSetMaxFan, []byte{val, 0x00, 0x00, 0x00})
		s.lastFanWriteAt = time.Now()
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
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		s.releaseMaxFanIfActiveLocked()
		s.status.OGHCompat.OverrideDetected = false
		s.overrideStreak = 0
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
			masterByte, _ := thermalModeByte("master", s.status.WMIProbe.ThermalPolicyVersion)
			_ = s.writeCommandLocked("enable-master-mode", cmdSetFanMode, []byte{0xFF, masterByte, 0x00, 0x00})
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
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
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
		if s.status.ControlMode == "curve" && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		}
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "restore-auto":
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		s.restoreAutoLocked()
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-gpu-power":
		var req struct {
			Level string `json:"level"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		lvl := strings.ToLower(strings.TrimSpace(req.Level))
		var customTGP, ppab byte
		switch lvl {
		case "minimum":
			customTGP, ppab = 0, 0
		case "medium":
			customTGP, ppab = 1, 0
		case "maximum":
			customTGP, ppab = 1, 1
		default:
			return OmenStatus{}, fmt.Errorf("不支持的 GPU 功耗档位: %s", req.Level)
		}
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		ok := s.writeCommandLocked("set-gpu-power", cmdSetGpuPower, []byte{customTGP, ppab, 0x01, 0x00})
		verified := s.status.HardwareMode == "preview" || s.status.Safety.DryRunWrites
		if s.status.HardwareMode == "live" && !s.status.Safety.DryRunWrites {
			for attempt := 0; attempt < 3; attempt++ {
				if attempt > 0 {
					time.Sleep(150 * time.Millisecond)
				}
				rb := s.hw.InvokeEx(biosCmdDefault, cmdGetGpuPower, []byte{0, 0, 0, 0})
				if rb.OK && len(rb.Data) >= 3 {
					rbTgp := rb.Data[0] != 0
					rbPpab := int(rb.Data[1])
					if (lvl == "minimum" && !rbTgp && rbPpab == 0) ||
						(lvl == "medium" && rbTgp && rbPpab == 0) ||
						(lvl == "maximum" && rbTgp && rbPpab > 0) {
						verified = true
						break
					}
				}
			}
		}
		if ok || verified {
			s.status.HardwareControls.GpuPower.Level = lvl
			s.status.HardwareControls.GpuPower.CustomTGP = customTGP != 0
			s.status.HardwareControls.GpuPower.PPABLevel = int(ppab)
			s.status.HardwareControls.GpuPower.DState = 1
			s.status.HardwareControls.GpuPower.Verified = verified
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-cpu-power":
		var req struct {
			PL1Watts int `json:"pl1Watts"`
			PL2Watts int `json:"pl2Watts"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		pl1 := clampInt(req.PL1Watts, cpuMinWatts, cpuMaxWatts)
		pl2 := clampInt(req.PL2Watts, cpuMinWatts, cpuMaxWatts)
		if pl2 < pl1 {
			pl2 = pl1
		}
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		ok := s.writeCommandLocked("set-cpu-power", cmdSetCpuPower, []byte{byte(pl1), byte(pl2), 0xFF, 0xFF})
		if ok {
			s.status.HardwareControls.CpuPower.Applied = true
			s.status.HardwareControls.CpuPower.PL1Watts = pl1
			s.status.HardwareControls.CpuPower.PL2Watts = pl2
			s.savePersistedStateLocked()
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "reset-cpu-power":
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		biosMode, _ := thermalModeByte(s.status.ThermalMode, s.status.WMIProbe.ThermalPolicyVersion)
		_ = s.writeCommandLocked("reset-cpu-power-by-mode", cmdSetFanMode, []byte{0xFF, biosMode, 0x00, 0x00})
		s.status.HardwareControls.CpuPower.Applied = false
		s.status.LastUpdated = time.Now().UnixMilli()
		s.savePersistedStateLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-battery-care":
		var req struct {
			Enabled bool `json:"enabled"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		val := byte(0)
		if req.Enabled {
			val = 1
		}
		if s.writeCommandLocked("set-battery-care", cmdBatteryCare, []byte{val, 0x00, 0x00, 0x00}) {
			s.status.HardwareControls.BatteryCare.Enabled = req.Enabled
		}
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-display-overdrive":
		var req struct {
			Enabled bool `json:"enabled"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		val := byte(0)
		if req.Enabled {
			val = 1
		}
		if s.writeCommandLocked("set-display-overdrive", cmdSetOverdrive, []byte{val, 0x00, 0x00, 0x00}) {
			s.status.HardwareControls.DisplayOverdrive.Enabled = req.Enabled
		}
		s.status.LastUpdated = time.Now().UnixMilli()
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
		s.probeExtendedFeaturesLocked()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "set-joint-learning":
		var req JointLearningConfig
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		req.LaptopWeight = clampInt(req.LaptopWeight, 0, 100)
		if req.MaxDeltaRPM <= 0 {
			req.MaxDeltaRPM = 1200
		}
		req.MaxDeltaRPM = clampInt(req.MaxDeltaRPM, 200, 3000)
		if req.NoiseOffsetDb < -12 {
			req.NoiseOffsetDb = -12
		} else if req.NoiseOffsetDb > 12 {
			req.NoiseOffsetDb = 12
		}
		mode := strings.ToLower(strings.TrimSpace(req.Mode))
		if mode != "fixed-offset" {
			mode = "noise-match"
		}
		req.Mode = mode
		req.ProtocolVersion = 1
		s.status.JointConfig = req
		if s.status.ControlMode == "curve" && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		} else {
			_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		}
		s.savePersistedStateLocked()
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "probe-scan-step":
		var req struct {
			RPM     int  `json:"rpm"`
			Restore bool `json:"restore"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		if req.Restore {
			if s.probePrevSaved {
				prevCtrl := s.probePrevControl
				prevTherm := s.probePrevThermal
				s.probePrevSaved = false
				if prevCtrl == "bios-auto" {
					s.restoreAutoLocked()
					if prevTherm != "" && prevTherm != "balanced" {
						if b, ok := thermalModeByte(prevTherm, s.status.WMIProbe.ThermalPolicyVersion); ok {
							_ = s.writeCommandLocked("restore-probe-thermal", cmdSetFanMode, []byte{0xFF, b, 0x00, 0x00})
							s.status.ThermalMode = prevTherm
						}
					}
				} else if prevCtrl == "curve" || prevCtrl == "manual" {
					s.status.ControlMode = prevCtrl
					s.status.ThermalMode = "master"
					s.applyActiveControlLocked(true)
				}
			}
			snap := s.snapshotLocked()
			s.mu.Unlock()
			return snap, nil
		}
		if err := s.requireWritableLocked(); err != nil {
			s.mu.Unlock()
			return OmenStatus{}, err
		}
		if !s.probePrevSaved {
			s.probePrevSaved = true
			s.probePrevControl = s.status.ControlMode
			s.probePrevThermal = s.status.ThermalMode
		}
		s.releaseMaxFanIfActiveLocked()
		targetRPM := clampInt(req.RPM, s.status.MinFanRPM, s.status.MaxFanRPM)
		lvl := clampInt(int(math.Round(float64(targetRPM)/100.0)), maxInt(safeDefaultMinLevel, s.status.MinFanRPM/100), maxInt(safeDefaultMaxLevel, s.status.MaxFanRPM/100))
		_ = s.writeCommandLocked("probe-scan-step", cmdSetFanLevel, []byte{byte(lvl), byte(lvl), 0x00, 0x00})
		s.lastSentCPU = lvl
		s.lastSentGPU = lvl
		s.lastFanWriteAt = time.Now()
		s.status.ControlActive = true
		s.status.CPULevel = lvl
		s.status.GPULevel = lvl
		s.status.CPURPM = lvl * 100
		s.status.GPURPM = lvl * 100
		_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "save-acoustic-lut":
		var req AcousticLUT
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		def := DefaultAcousticLUT(s.status.MinFanRPM, s.status.MaxFanRPM)
		lp := NormalizeAcousticPoints(req.LaptopPoints)
		if len(lp) < 2 {
			lp = def.LaptopPoints
		}
		cp := NormalizeAcousticPoints(req.CoolerPoints)
		if len(cp) < 2 {
			cp = def.CoolerPoints
		}
		src := strings.TrimSpace(req.Source)
		if src == "" {
			src = "scanned"
		}
		s.status.AcousticLUT = AcousticLUT{
			AmbientDb:    req.AmbientDb,
			LaptopPoints: lp,
			CoolerPoints: cp,
			UpdatedAt:    time.Now().UnixMilli(),
			Source:       src,
		}
		if s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		} else {
			_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		}
		s.savePersistedStateLocked()
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "record-cooler-noise-point":
		var req struct {
			RPM     int     `json:"rpm"`
			NoiseDb float64 `json:"noiseDb"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		rpmVal := clampInt(req.RPM, 400, 8000)
		s.status.AcousticLUT.CoolerPoints = UpsertAcousticPoint(s.status.AcousticLUT.CoolerPoints, rpmVal, req.NoiseDb)
		if s.status.AcousticLUT.Source == "default" {
			s.status.AcousticLUT.Source = "calibrated"
		}
		s.status.AcousticLUT.UpdatedAt = time.Now().UnixMilli()
		if s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		} else {
			_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		}
		s.savePersistedStateLocked()
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "reset-acoustic-lut":
		s.mu.Lock()
		s.status.AcousticLUT = DefaultAcousticLUT(s.status.MinFanRPM, s.status.MaxFanRPM)
		if s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(true)
		} else {
			_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		}
		s.savePersistedStateLocked()
		s.status.LastUpdated = time.Now().UnixMilli()
		snap := s.snapshotLocked()
		s.mu.Unlock()
		return snap, nil

	case "apply-joint-offset":
		var req struct {
			ExternalHookBiasRPM *int     `json:"externalHookBiasRpm"`
			LaptopWeight        *int     `json:"laptopWeight"`
			NoiseOffsetDb       *float64 `json:"noiseOffsetDb"`
		}
		if err := json.Unmarshal(payload, &req); err != nil {
			return OmenStatus{}, err
		}
		s.mu.Lock()
		if req.ExternalHookBiasRPM != nil {
			s.status.JointConfig.ExternalHookBiasRPM = clampInt(*req.ExternalHookBiasRPM, -2000, 2000)
		}
		if req.LaptopWeight != nil {
			s.status.JointConfig.LaptopWeight = clampInt(*req.LaptopWeight, 0, 100)
		}
		if req.NoiseOffsetDb != nil {
			v := *req.NoiseOffsetDb
			if v < -12 {
				v = -12
			} else if v > 12 {
				v = 12
			}
			s.status.JointConfig.NoiseOffsetDb = v
		}
		if s.status.ControlMode == "curve" && s.status.JointConfig.Enabled && s.status.OGHCompat.Mode != "observe" {
			s.applyActiveControlLocked(false)
		} else {
			_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
		}
		s.savePersistedStateLocked()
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

func parseFanRpmBuffer(data []byte) (int, int, bool) {
	if len(data) < 4 {
		return 0, 0, false
	}
	le1 := int(data[0]) | (int(data[1]) << 8)
	le2 := int(data[2]) | (int(data[3]) << 8)
	if le1 >= 0 && le1 <= 8000 && le2 >= 0 && le2 <= 8000 && (le1 > 0 || le2 > 0) {
		return le1, le2, true
	}
	be1 := (int(data[0]) << 8) | int(data[1])
	be2 := (int(data[2]) << 8) | int(data[3])
	if be1 >= 0 && be1 <= 8000 && be2 >= 0 && be2 <= 8000 && (be1 > 0 || be2 > 0) {
		return be1, be2, true
	}
	return 0, 0, false
}

func (s *OmenServer) stepTick() {
	s.mu.Lock()
	now := time.Now()
	prevCPURPM := s.status.CPURPM
	prevGPURPM := s.status.GPURPM
	prevCPUTemp := s.status.CPUTemp
	prevGPUTemp := s.status.GPUTemp
	prevActive := s.status.ControlActive
	prevOverride := s.status.OGHCompat.OverrideDetected
	prevOGHRunning := s.status.OGHCompat.Running

	if now.Sub(s.lastOGHScanAt) >= 10*time.Second {
		s.refreshOGHLocked()
	}

	if s.status.OGHCompat.Mode == "observe" {
		if now.Sub(s.lastTelemetryAt) >= time.Duration(s.status.OGHCompat.PollIntervalMs)*time.Millisecond {
			s.refreshSimulatedOrLiveTelemetryLocked()
			s.lastTelemetryAt = now
		}
	} else if s.status.MaxFan {
		if now.Sub(s.lastTelemetryAt) >= time.Duration(s.status.OGHCompat.PollIntervalMs)*time.Millisecond {
			s.refreshSimulatedOrLiveTelemetryLocked()
			s.lastTelemetryAt = now
			if s.status.HardwareMode == "live" && !s.status.Safety.DryRunWrites {
				floor := int(float64(s.status.MaxFanRPM) * 0.85)
				if s.status.CPURPM < floor && s.status.GPURPM < floor {
					s.maxDropStreak++
					if s.maxDropStreak >= 2 {
						if s.status.OGHCompat.Mode == "takeover" {
							_ = s.writeCommandLocked("reassert-max-fan", cmdSetMaxFan, []byte{0x01, 0x00, 0x00, 0x00})
							s.lastFanWriteAt = now
						} else if s.status.OGHCompat.Running {
							s.recordOverrideLocked("检测到强冷模式转速被外部软件回落")
						}
						s.maxDropStreak = 0
					}
				} else {
					s.maxDropStreak = 0
				}
			}
		}
	} else if (s.status.ControlMode == "curve" || s.status.ControlMode == "manual") && s.status.ThermalMode == "master" {
		s.applyActiveControlLocked(false)
		if now.Sub(s.lastTelemetryAt) >= time.Duration(s.status.OGHCompat.PollIntervalMs)*time.Millisecond {
			s.lastTelemetryAt = now
			if s.status.OGHCompat.Running && s.status.OGHCompat.Mode == "coexist" &&
				s.status.HardwareMode == "live" && !s.status.Safety.DryRunWrites &&
				now.Sub(s.lastFanWriteAt) >= 4*time.Second {
				s.checkExternalOverrideLocked()
			}
		}
	} else {
		if now.Sub(s.lastTelemetryAt) >= time.Duration(s.status.OGHCompat.PollIntervalMs)*time.Millisecond {
			s.refreshSimulatedOrLiveTelemetryLocked()
			s.lastTelemetryAt = now
		}
	}

	if s.status.HardwareMode == "live" && now.Sub(s.lastChassisTempAt) >= 5*time.Second &&
		now.Sub(s.lastTelemetryAt) < 1500*time.Millisecond {
		if res := s.hw.InvokeEx(biosCmdDefault, cmdGetTemp, []byte{0x00, 0, 0, 0}); res.OK && len(res.Data) >= 1 && res.Data[0] > 0 && res.Data[0] < 110 {
			s.status.HardwareControls.ChassisTemp = float64(res.Data[0])
		}
		s.lastChassisTempAt = now
	}

	s.status.LastUpdated = now.UnixMilli()
	changed := prevCPURPM != s.status.CPURPM ||
		prevGPURPM != s.status.GPURPM ||
		prevCPUTemp != s.status.CPUTemp ||
		prevGPUTemp != s.status.GPUTemp ||
		prevActive != s.status.ControlActive ||
		prevOverride != s.status.OGHCompat.OverrideDetected ||
		prevOGHRunning != s.status.OGHCompat.Running
	s.mu.Unlock()

	if changed {
		s.emitStatusEvent()
	}
}

func (s *OmenServer) recordOverrideLocked(reason string) {
	if !s.status.OGHCompat.OverrideDetected {
		s.status.OGHCompat.OverrideCount++
	}
	s.status.OGHCompat.OverrideDetected = true
	s.status.OGHCompat.LastOverrideMessage = reason
}

func (s *OmenServer) checkExternalOverrideLocked() {
	res := s.hw.InvokeEx(biosCmdDefault, cmdCurrentLevel, []byte{0, 0, 0, 0})
	if !res.OK || len(res.Data) < 2 {
		return
	}
	cLvl := int(res.Data[0])
	gLvl := int(res.Data[1])
	// Ignore all-zero EC mailbox collision frames.
	if cLvl == 0 && gLvl == 0 {
		return
	}
	diffC := cLvl - s.lastSentCPU
	if diffC < 0 {
		diffC = -diffC
	}
	diffG := gLvl - s.lastSentGPU
	if diffG < 0 {
		diffG = -diffG
	}
	if diffC > 5 || diffG > 5 {
		s.overrideStreak++
		if s.overrideStreak >= 2 {
			s.recordOverrideLocked(fmt.Sprintf("目标转速 (L%d/L%d) 与实测回读 (L%d/L%d) 偏差过大，疑似被 OMEN Gaming Hub 接管", s.lastSentCPU, s.lastSentGPU, cLvl, gLvl))
		}
	} else {
		s.overrideStreak = 0
		s.status.OGHCompat.OverrideDetected = false
		s.status.OGHCompat.LastOverrideMessage = ""
	}
}

func (s *OmenServer) refreshSimulatedOrLiveTelemetryLocked() {
	if s.status.HardwareMode == "live" && !s.status.Safety.DryRunWrites {
		if s.status.WMIProbe.ThermalPolicyVersion >= 2 {
			if rpmRes := s.hw.InvokeEx(biosCmdDefault, cmdGetFanRPM, []byte{0, 0, 0, 0}); rpmRes.OK {
				if f1, f2, valid := parseFanRpmBuffer(rpmRes.Data); valid {
					s.status.CPURPM = f1
					s.status.GPURPM = f2
					s.status.CPULevel = f1 / 100
					s.status.GPULevel = f2 / 100
					s.status.RPMEstimated = false
					return
				}
			}
			if v2Res := s.hw.InvokeEx(biosCmdDefault, cmdCurrentLevelV2, []byte{0, 0, 0, 0}); v2Res.OK && len(v2Res.Data) >= 2 {
				cLvl := int(v2Res.Data[0])
				gLvl := int(v2Res.Data[1])
				if cLvl > 0 || gLvl > 0 || (!s.status.ControlActive && s.status.CPURPM <= 1000 && s.status.GPURPM <= 1000) {
					s.status.CPULevel = cLvl
					s.status.GPULevel = gLvl
					s.status.CPURPM = cLvl * 100
					s.status.GPURPM = gLvl * 100
					s.status.RPMEstimated = true
					return
				}
			}
		}

		res := s.hw.InvokeEx(biosCmdDefault, cmdCurrentLevel, []byte{0, 0, 0, 0})
		if res.OK && len(res.Data) >= 2 {
			cLvl := int(res.Data[0])
			gLvl := int(res.Data[1])
			// Ignore bogus zero frames produced when OGH races the EC mailbox.
			if cLvl == 0 && gLvl == 0 && (s.status.ControlActive || s.status.CPURPM > 1000 || s.status.GPURPM > 1000) {
				return
			}
			s.status.CPULevel = cLvl
			s.status.GPULevel = gLvl
			s.status.CPURPM = cLvl * 100
			s.status.GPURPM = gLvl * 100
			s.status.RPMEstimated = true
		}
		return
	}
	if !s.status.ControlActive {
		baseCPU := EvaluateCurveRPM(DefaultCurvePreset(s.status.ThermalMode, s.status.MinFanRPM, s.status.MaxFanRPM), s.status.CPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM)
		baseGPU := EvaluateCurveRPM(DefaultCurvePreset(s.status.ThermalMode, s.status.MinFanRPM, s.status.MaxFanRPM), s.status.GPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM)
		s.status.CPURPM = baseCPU
		s.status.GPURPM = baseGPU
		s.status.CPULevel = baseCPU / 100
		s.status.GPULevel = baseGPU / 100
	}
}

func (s *OmenServer) applyActiveControlLocked(force bool) {
	if s.status.OGHCompat.Mode == "observe" {
		return
	}
	now := time.Now()
	var targetCPU, targetGPU int
	switch s.status.ControlMode {
	case "manual":
		targetCPU = s.status.Manual.CPURPM
		targetGPU = s.status.Manual.GPURPM
	case "curve":
		baseCPU := StepCurveTarget(&s.cpuSmooth, s.status.Curves.CPU, s.status.CPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM, now)
		baseGPU := StepCurveTarget(&s.gpuSmooth, s.status.Curves.GPU, s.status.GPUTemp, s.status.MinFanRPM, s.status.MaxFanRPM, now)
		adjCPU, adjGPU, jst := s.computeJointTargetsLocked(baseCPU, baseGPU)
		s.status.JointStatus = jst
		targetCPU = adjCPU
		targetGPU = adjGPU
	default:
		return
	}

	minLvl := maxInt(safeDefaultMinLevel, s.status.MinFanRPM/100)
	maxLvl := maxInt(minLvl+1, s.status.MaxFanRPM/100)
	cpuLvl := clampInt(int(math.Round(float64(targetCPU)/100.0)), minLvl, maxLvl)
	gpuLvl := clampInt(int(math.Round(float64(targetGPU)/100.0)), minLvl, maxLvl)

	keepaliveInterval := 30 * time.Second
	if s.status.OGHCompat.Mode == "takeover" {
		keepaliveInterval = 15 * time.Second
	}
	keepaliveDue := s.lastFanWriteAt.IsZero() || now.Sub(s.lastFanWriteAt) >= keepaliveInterval

	if force || cpuLvl != s.lastSentCPU || gpuLvl != s.lastSentGPU || keepaliveDue {
		op := "set-fan-level"
		if !force && cpuLvl == s.lastSentCPU && gpuLvl == s.lastSentGPU && keepaliveDue {
			op = "keepalive-fan-level"
		}
		_ = s.writeCommandLocked(op, cmdSetFanLevel, []byte{byte(cpuLvl), byte(gpuLvl), 0x00, 0x00})
		s.lastSentCPU = cpuLvl
		s.lastSentGPU = gpuLvl
		s.lastFanWriteAt = now
	}
	s.status.ControlActive = true
	s.status.CPULevel = cpuLvl
	s.status.GPULevel = gpuLvl
	s.status.CPURPM = cpuLvl * 100
	s.status.GPURPM = gpuLvl * 100
	s.status.LastUpdated = now.UnixMilli()
}

func (s *OmenServer) restoreAutoLocked() {
	s.releaseMaxFanIfActiveLocked()
	_ = s.writeCommandLocked("restore-fan-auto", cmdSetFanLevel, []byte{0x00, 0x00, 0x00, 0x00})
	balancedByte, _ := thermalModeByte("balanced", s.status.WMIProbe.ThermalPolicyVersion)
	_ = s.writeCommandLocked("restore-balanced-mode", cmdSetFanMode, []byte{0xFF, balancedByte, 0x00, 0x00})
	s.status.ControlMode = "bios-auto"
	s.status.ThermalMode = "balanced"
	s.status.ControlActive = false
	s.status.OGHCompat.OverrideDetected = false
	s.status.OGHCompat.LastOverrideMessage = ""
	s.overrideStreak = 0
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
		res := s.hw.InvokeEx(biosCmdDefault, commandType, payload)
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
	_, _, s.status.JointStatus = s.computeJointTargetsLocked(s.status.CPURPM, s.status.GPURPM)
	copyStatus := s.status
	copyStatus.Curves.CPU.Points = append([]CurvePoint(nil), s.status.Curves.CPU.Points...)
	copyStatus.Curves.GPU.Points = append([]CurvePoint(nil), s.status.Curves.GPU.Points...)
	copyStatus.AcousticLUT.LaptopPoints = append([]AcousticPoint(nil), s.status.AcousticLUT.LaptopPoints...)
	copyStatus.AcousticLUT.CoolerPoints = append([]AcousticPoint(nil), s.status.AcousticLUT.CoolerPoints...)
	copyStatus.WMIProbe.FanTypes = append([]FanTypeDescriptor{}, s.status.WMIProbe.FanTypes...)
	copyStatus.OGHCompat.Services = append([]string{}, s.status.OGHCompat.Services...)
	copyStatus.OGHCompat.Processes = append([]string{}, s.status.OGHCompat.Processes...)
	copyStatus.OGHCompat.ExternalTuningTools = append([]string{}, s.status.OGHCompat.ExternalTuningTools...)
	copyStatus.CommandLogs = append([]CommandTraceEntry{}, s.status.CommandLogs...)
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
	if mode, ok := normalizeOGHMode(st.OGHCompatMode); ok {
		s.status.OGHCompat.Mode = mode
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
	if st.CpuPower != nil {
		if st.CpuPower.PL1Watts > 0 {
			s.status.HardwareControls.CpuPower.PL1Watts = clampInt(st.CpuPower.PL1Watts, cpuMinWatts, cpuMaxWatts)
		}
		if st.CpuPower.PL2Watts > 0 {
			s.status.HardwareControls.CpuPower.PL2Watts = clampInt(st.CpuPower.PL2Watts, cpuMinWatts, cpuMaxWatts)
		}
	}
	if st.AcousticLUT != nil {
		def := DefaultAcousticLUT(s.status.MinFanRPM, s.status.MaxFanRPM)
		lp := NormalizeAcousticPoints(st.AcousticLUT.LaptopPoints)
		if len(lp) >= 2 {
			s.status.AcousticLUT.LaptopPoints = lp
		} else {
			s.status.AcousticLUT.LaptopPoints = def.LaptopPoints
		}
		cp := NormalizeAcousticPoints(st.AcousticLUT.CoolerPoints)
		if len(cp) >= 2 {
			s.status.AcousticLUT.CoolerPoints = cp
		} else {
			s.status.AcousticLUT.CoolerPoints = def.CoolerPoints
		}
		if st.AcousticLUT.AmbientDb > 0 {
			s.status.AcousticLUT.AmbientDb = st.AcousticLUT.AmbientDb
		}
		if st.AcousticLUT.UpdatedAt > 0 {
			s.status.AcousticLUT.UpdatedAt = st.AcousticLUT.UpdatedAt
		}
		if st.AcousticLUT.Source != "" {
			s.status.AcousticLUT.Source = st.AcousticLUT.Source
		}
	}
	if st.JointConfig != nil {
		jc := *st.JointConfig
		jc.LaptopWeight = clampInt(jc.LaptopWeight, 0, 100)
		if jc.MaxDeltaRPM <= 0 {
			jc.MaxDeltaRPM = 1200
		}
		jc.MaxDeltaRPM = clampInt(jc.MaxDeltaRPM, 200, 3000)
		if jc.Mode != "fixed-offset" {
			jc.Mode = "noise-match"
		}
		jc.ProtocolVersion = 1
		s.status.JointConfig = jc
	}
}

func (s *OmenServer) savePersistedStateLocked() {
	path := s.stateFilePath()
	if path == "" {
		return
	}
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	st := persistedState{
		OGHCompatMode: s.status.OGHCompat.Mode,
		ThermalMode:   s.status.ThermalMode,
		ControlMode:   s.status.ControlMode,
		Manual:        s.status.Manual,
		Curves:        s.status.Curves,
		AcousticLUT:   &s.status.AcousticLUT,
		JointConfig:   &s.status.JointConfig,
		CpuPower: &struct {
			PL1Watts int `json:"pl1Watts"`
			PL2Watts int `json:"pl2Watts"`
		}{
			PL1Watts: s.status.HardwareControls.CpuPower.PL1Watts,
			PL2Watts: s.status.HardwareControls.CpuPower.PL2Watts,
		},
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

func absInt(v int) int {
	if v < 0 {
		return -v
	}
	return v
}

func DefaultAcousticLUT(minRPM, maxRPM int) AcousticLUT {
	if minRPM <= 0 {
		minRPM = 1200
	}
	if maxRPM <= minRPM+400 {
		maxRPM = 5800
	}
	span := maxRPM - minRPM
	return AcousticLUT{
		AmbientDb: 34.0,
		LaptopPoints: []AcousticPoint{
			{RPM: minRPM, NoiseDb: 4.0},
			{RPM: minRPM + span/4, NoiseDb: 8.5},
			{RPM: minRPM + span/2, NoiseDb: 14.0},
			{RPM: minRPM + (span*3)/4, NoiseDb: 20.0},
			{RPM: maxRPM, NoiseDb: 26.0},
		},
		CoolerPoints: []AcousticPoint{
			{RPM: 1200, NoiseDb: 3.5},
			{RPM: 2000, NoiseDb: 7.5},
			{RPM: 2800, NoiseDb: 12.5},
			{RPM: 3800, NoiseDb: 18.0},
			{RPM: 5000, NoiseDb: 24.5},
		},
		Source: "default",
	}
}

func NormalizeAcousticPoints(points []AcousticPoint) []AcousticPoint {
	if len(points) == 0 {
		return []AcousticPoint{}
	}
	clean := make([]AcousticPoint, 0, len(points))
	for _, pt := range points {
		rpm := clampInt(pt.RPM, 400, 9000)
		db := pt.NoiseDb
		if math.IsNaN(db) || math.IsInf(db, 0) {
			continue
		}
		if db < 0 {
			db = 0
		} else if db > 80 {
			db = 80
		}
		clean = append(clean, AcousticPoint{
			RPM:     rpm,
			NoiseDb: math.Round(db*10) / 10,
		})
	}
	sort.SliceStable(clean, func(i, j int) bool {
		return clean[i].RPM < clean[j].RPM
	})
	dedup := make([]AcousticPoint, 0, len(clean))
	for _, pt := range clean {
		if len(dedup) > 0 && absInt(dedup[len(dedup)-1].RPM-pt.RPM) < 100 {
			dedup[len(dedup)-1] = pt
			continue
		}
		dedup = append(dedup, pt)
	}
	return dedup
}

func UpsertAcousticPoint(points []AcousticPoint, rpm int, noiseDb float64) []AcousticPoint {
	merged := append([]AcousticPoint(nil), points...)
	merged = append(merged, AcousticPoint{RPM: rpm, NoiseDb: noiseDb})
	return NormalizeAcousticPoints(merged)
}

func InterpolateNoiseDb(points []AcousticPoint, rpm int) float64 {
	if len(points) == 0 {
		return 0
	}
	if rpm <= points[0].RPM {
		return math.Round(points[0].NoiseDb*10) / 10
	}
	last := points[len(points)-1]
	if rpm >= last.RPM {
		return math.Round(last.NoiseDb*10) / 10
	}
	for i := 1; i < len(points); i++ {
		l, r := points[i-1], points[i]
		if rpm <= r.RPM {
			span := r.RPM - l.RPM
			if span <= 0 {
				return math.Round(r.NoiseDb*10) / 10
			}
			val := l.NoiseDb + float64(rpm-l.RPM)/float64(span)*(r.NoiseDb-l.NoiseDb)
			return math.Round(val*10) / 10
		}
	}
	return math.Round(last.NoiseDb*10) / 10
}

func InvertNoiseToRPM(points []AcousticPoint, targetDb float64, minRPM, maxRPM int) int {
	if len(points) == 0 {
		return clampInt((minRPM+maxRPM)/2, minRPM, maxRPM)
	}
	if targetDb <= points[0].NoiseDb {
		return clampInt(points[0].RPM, minRPM, maxRPM)
	}
	last := points[len(points)-1]
	if targetDb >= last.NoiseDb {
		return clampInt(last.RPM, minRPM, maxRPM)
	}
	for i := 1; i < len(points); i++ {
		l, r := points[i-1], points[i]
		if (l.NoiseDb <= targetDb && targetDb <= r.NoiseDb) || r.RPM == l.RPM {
			dbSpan := r.NoiseDb - l.NoiseDb
			if math.Abs(dbSpan) < 0.05 {
				return clampInt(r.RPM, minRPM, maxRPM)
			}
			ratio := (targetDb - l.NoiseDb) / dbSpan
			if ratio < 0 {
				ratio = 0
			} else if ratio > 1 {
				ratio = 1
			}
			rpm := int(math.Round(float64(l.RPM) + ratio*float64(r.RPM-l.RPM)))
			rpm = ((rpm + 50) / 100) * 100
			return clampInt(rpm, minRPM, maxRPM)
		}
	}
	return clampInt(last.RPM, minRPM, maxRPM)
}

func applyJointSafetyGuard(delta int, temp float64) int {
	if delta >= 0 {
		return delta
	}
	if temp >= 88 {
		return 0
	}
	if temp >= 78 {
		factor := (88.0 - temp) / 10.0
		return int(math.Round(float64(delta) * factor))
	}
	return delta
}

func (s *OmenServer) computeJointTargetsLocked(baseCPU, baseGPU int) (int, int, JointLearningStatus) {
	avgLaptopRPM := (baseCPU + baseGPU) / 2
	if avgLaptopRPM <= 0 {
		avgLaptopRPM = (s.status.CPURPM + s.status.GPURPM) / 2
	}
	laptopNoise := InterpolateNoiseDb(s.status.AcousticLUT.LaptopPoints, avgLaptopRPM)

	coolerRefRPM := 0
	if s.status.Cooler.Connected && s.status.Cooler.RPM > 0 {
		if strings.EqualFold(s.status.Cooler.SpeedUnit, "percent") && s.status.Cooler.RPM <= 100 {
			coolerRefRPM = 1200 + int(math.Round(float64(s.status.Cooler.RPM)/100.0*float64(5000-1200)))
		} else {
			coolerRefRPM = s.status.Cooler.RPM
		}
	} else if s.status.HardwareMode != "live" {
		coolerRefRPM = 2400
	}

	var coolerNoise float64
	if coolerRefRPM > 0 {
		coolerNoise = InterpolateNoiseDb(s.status.AcousticLUT.CoolerPoints, coolerRefRPM)
	}
	weightOffsetDb := (float64(clampInt(s.status.JointConfig.LaptopWeight, 0, 100)) - 50.0) / 50.0 * 8.0
	targetLaptopDb := coolerNoise + weightOffsetDb + s.status.JointConfig.NoiseOffsetDb
	matchedRPM := InvertNoiseToRPM(s.status.AcousticLUT.LaptopPoints, targetLaptopDb, s.status.MinFanRPM, s.status.MaxFanRPM)

	status := JointLearningStatus{
		Active:             false,
		CoolerNoiseDb:      coolerNoise,
		LaptopNoiseDb:      laptopNoise,
		NoiseDiffDb:        math.Round((laptopNoise-coolerNoise)*10) / 10,
		NoiseMatchedRPM:    matchedRPM,
		EffectiveTargetCPU: baseCPU,
		EffectiveTargetGPU: baseGPU,
	}

	if !s.status.JointConfig.Enabled {
		status.Reason = "联合等噪尚未开启（当前仅展示两侧声学对比）"
		return baseCPU, baseGPU, status
	}
	if coolerRefRPM == 0 {
		status.Reason = "等待外置散热器连接并上报实时转速"
		return baseCPU, baseGPU, status
	}
	if s.status.ControlMode != "curve" {
		status.Reason = "切为「温控曲线」模式后将按等噪权重点动态微调"
		return baseCPU, baseGPU, status
	}

	maxDelta := s.status.JointConfig.MaxDeltaRPM
	if maxDelta <= 0 {
		maxDelta = 1200
	}
	var deltaCPU, deltaGPU int
	if s.status.JointConfig.Mode == "fixed-offset" {
		deltaCPU = s.status.JointConfig.ExternalHookBiasRPM
		deltaGPU = s.status.JointConfig.ExternalHookBiasRPM
	} else {
		deltaCPU = clampInt(matchedRPM-baseCPU, -maxDelta, maxDelta) + s.status.JointConfig.ExternalHookBiasRPM
		deltaGPU = clampInt(matchedRPM-baseGPU, -maxDelta, maxDelta) + s.status.JointConfig.ExternalHookBiasRPM
	}

	deltaCPU = applyJointSafetyGuard(deltaCPU, s.status.CPUTemp)
	deltaGPU = applyJointSafetyGuard(deltaGPU, s.status.GPUTemp)

	effCPU := clampInt(baseCPU+deltaCPU, s.status.MinFanRPM, s.status.MaxFanRPM)
	effGPU := clampInt(baseGPU+deltaGPU, s.status.MinFanRPM, s.status.MaxFanRPM)
	effNoise := InterpolateNoiseDb(s.status.AcousticLUT.LaptopPoints, (effCPU+effGPU)/2)

	status.Active = true
	status.LaptopNoiseDb = effNoise
	status.NoiseDiffDb = math.Round((effNoise-coolerNoise)*10) / 10
	status.AppliedDeltaCPU = effCPU - baseCPU
	status.AppliedDeltaGPU = effGPU - baseGPU
	status.EffectiveTargetCPU = effCPU
	status.EffectiveTargetGPU = effGPU
	if (deltaCPU < 0 || deltaGPU < 0) && (s.status.CPUTemp >= 78 || s.status.GPUTemp >= 78) {
		status.Reason = "高温保护已自动收窄降速幅度，优先保障散热"
	} else {
		status.Reason = "联合等噪动态平衡生效中"
	}
	return effCPU, effGPU, status
}

func main() {
	dataDir := strings.TrimSpace(os.Getenv("FANCONTROL_PLUGIN_DATA_DIR"))
	server := NewOmenServer(realHardware{}, dataDir, os.Stdout)
	if err := server.Run(os.Stdin); err != nil {
		fmt.Fprintf(os.Stderr, "omen-fan sidecar exited with error: %v\n", err)
		os.Exit(1)
	}
}
