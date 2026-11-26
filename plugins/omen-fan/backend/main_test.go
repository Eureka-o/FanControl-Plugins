package main

import (
	"bytes"
	"encoding/json"
	"strings"
	"sync"
	"testing"
	"time"
)

type recordedCall struct {
	command uint32
	cmdType uint32
	payload []byte
}

type mockHardware struct {
	mu         sync.Mutex
	probe      WMIProbeResult
	ogh        OGHSnapshot
	invokes    []recordedCall
	readLevels [2]byte
	gpuPower   [3]byte
	batteryOn  bool
	overdrive  bool
	muxMode    byte
}

func newDefaultMockHardware() *mockHardware {
	return &mockHardware{
		probe: WMIProbeResult{
			Supported:            true,
			SwFanControl:         true,
			ThermalPolicyVersion: 1,
			AdapterWatts:         280,
			FanCount:             2,
			CPULevel:             20,
			GPULevel:             18,
			MaxCPULevel:          58,
			MaxGPULevel:          58,
		},
		readLevels: [2]byte{20, 18},
		gpuPower:   [3]byte{1, 1, 1},
		overdrive:  true,
		muxMode:    0,
	}
}

func (m *mockHardware) Probe() WMIProbeResult {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.probe
}

func (m *mockHardware) DetectOGH() OGHSnapshot {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.ogh
}

func (m *mockHardware) Invoke(commandType uint32, payload []byte) WMICommandResult {
	return m.InvokeEx(biosCmdDefault, commandType, payload)
}

func (m *mockHardware) InvokeEx(command, commandType uint32, payload []byte) WMICommandResult {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.invokes = append(m.invokes, recordedCall{
		command: command,
		cmdType: commandType,
		payload: append([]byte(nil), payload...),
	})

	if command == biosCmdLegacy {
		switch commandType {
		case cmdLegacyGetGpuMux:
			return WMICommandResult{OK: true, Message: "ok", Data: []byte{m.muxMode, 0, 0, 0}}
		case cmdLegacyGetAdp:
			return WMICommandResult{OK: true, Message: "ok", Data: []byte{0, 0x80, 0, 56}} // 56*5=280W
		}
	}

	switch commandType {
	case cmdCurrentLevel:
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{m.readLevels[0], m.readLevels[1]}}
	case cmdGetGpuPower:
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{m.gpuPower[0], m.gpuPower[1], m.gpuPower[2], 0}}
	case cmdSetGpuPower:
		if len(payload) >= 3 {
			m.gpuPower = [3]byte{payload[0], payload[1], payload[2]}
		}
		return WMICommandResult{OK: true, Message: "ok"}
	case cmdBatteryCare:
		if len(payload) > 0 && payload[0] <= 1 {
			m.batteryOn = payload[0] == 1
		}
		v := byte(0)
		if m.batteryOn {
			v = 1
		}
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{v, 0, 0, 0}}
	case cmdGetOverdrive:
		v := byte(0)
		if m.overdrive {
			v = 1
		}
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{v, 0, 0, 0}}
	case cmdSetOverdrive:
		if len(payload) > 0 {
			m.overdrive = payload[0] != 0
		}
		return WMICommandResult{OK: true, Message: "ok"}
	case cmdGetTemp:
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{42, 0, 0, 0}}
	default:
		return WMICommandResult{OK: true, Message: "ok", Data: []byte{28, 25}}
	}
}

func TestCurveEvaluationAndEmergencyProtection(t *testing.T) {
	curve := DefaultCurvePreset("balanced", 1200, 6000)
	low := EvaluateCurveRPM(curve, 35, 1200, 6000)
	if low != 1200 {
		t.Fatalf("expected min RPM 1200 at 35C, got %d", low)
	}
	high := EvaluateCurveRPM(curve, 93, 1200, 6000)
	if high != 6000 {
		t.Fatalf("expected emergency max RPM 6000 at 93C, got %d", high)
	}
}

func TestOmenProtocolFlowAndRestoreOnShutdown(t *testing.T) {
	hw := newDefaultMockHardware()
	var out bytes.Buffer
	srv := NewOmenServer(hw, t.TempDir(), &out)

	input := strings.Join([]string{
		`{"type":"event","event":"system-telemetry","payload":{"cpuTemp":76,"gpuTemp":69,"cpuPowerWatts":42,"gpuPowerWatts":88,"cpuModel":"Ryzen 9","gpuModel":"RTX 5060","bridgeOk":true}}`,
		`{"type":"request","id":"1","method":"set-manual-fan","payload":{"cpuRpm":3600,"gpuRpm":3400,"linked":false}}`,
		`{"type":"request","id":"2","method":"get-status","payload":{}}`,
		`{"type":"request","id":"3","method":"shutdown","payload":{}}`,
	}, "\n") + "\n"

	if err := srv.Run(strings.NewReader(input)); err != nil {
		t.Fatalf("server run failed: %v", err)
	}

	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) < 4 {
		t.Fatalf("expected hello + 3 responses, got %d lines: %s", len(lines), out.String())
	}

	var hello sidecarEnvelope
	if err := json.Unmarshal([]byte(lines[0]), &hello); err != nil {
		t.Fatalf("decode hello failed: %v", err)
	}
	if hello.Type != "hello" || hello.PluginID != pluginID || hello.Supported == nil || !*hello.Supported {
		t.Fatalf("unexpected hello: %+v", hello)
	}

	var statusResp struct {
		Type    string     `json:"type"`
		ID      string     `json:"id"`
		OK      bool       `json:"ok"`
		Payload OmenStatus `json:"payload"`
	}
	if err := json.Unmarshal([]byte(lines[2]), &statusResp); err != nil {
		t.Fatalf("decode status response failed: %v", err)
	}
	if !statusResp.OK || statusResp.Payload.CPUTemp != 76 || statusResp.Payload.CPURPM != 3600 {
		t.Fatalf("unexpected status payload: %+v", statusResp.Payload)
	}

	foundRestore := false
	for _, call := range hw.invokes {
		if call.cmdType == cmdSetFanLevel && len(call.payload) >= 2 && call.payload[0] == 0 && call.payload[1] == 0 {
			foundRestore = true
			break
		}
	}
	if !foundRestore {
		t.Fatalf("expected BIOS auto-restore write (0x2E [0,0,0,0]) on shutdown, got %+v", hw.invokes)
	}
}

func TestThermalModeMappingAndMaxFanRelease(t *testing.T) {
	// Verify V0 vs V1 quiet byte mapping.
	if b, ok := thermalModeByte("quiet", 0); !ok || b != 0x03 {
		t.Fatalf("V0 quiet = 0x%02X, want 0x03", b)
	}
	if b, ok := thermalModeByte("quiet", 1); !ok || b != 0x50 {
		t.Fatalf("V1 quiet = 0x%02X, want 0x50", b)
	}

	hw := newDefaultMockHardware()
	var out bytes.Buffer
	srv := NewOmenServer(hw, t.TempDir(), &out)

	if _, err := srv.dispatchMethod("set-max-fan", json.RawMessage(`{"enabled":true}`)); err != nil {
		t.Fatal(err)
	}
	hw.mu.Lock()
	hw.invokes = nil
	hw.mu.Unlock()

	st, err := srv.dispatchMethod("set-thermal-mode", json.RawMessage(`{"mode":"quiet"}`))
	if err != nil {
		t.Fatal(err)
	}
	if st.MaxFan || st.ThermalMode != "quiet" {
		t.Fatalf("expected maxFan cleared and quiet selected, got %+v", st)
	}

	var clearedMax, sentQuiet bool
	for _, c := range hw.invokes {
		if c.cmdType == cmdSetMaxFan && len(c.payload) > 0 && c.payload[0] == 0 {
			clearedMax = true
		}
		if c.cmdType == cmdSetFanMode && len(c.payload) >= 2 && c.payload[1] == 0x50 {
			sentQuiet = true
		}
	}
	if !clearedMax || !sentQuiet {
		t.Fatalf("expected max fan release (0x27 0) and V1 quiet mode (0x1A 0x50), calls=%+v", hw.invokes)
	}
}

func TestHardwarePowerBatteryAndOverdriveCommands(t *testing.T) {
	hw := newDefaultMockHardware()
	var out bytes.Buffer
	srv := NewOmenServer(hw, t.TempDir(), &out)

	st, err := srv.dispatchMethod("set-gpu-power", json.RawMessage(`{"level":"maximum"}`))
	if err != nil {
		t.Fatal(err)
	}
	if !st.HardwareControls.GpuPower.Verified || !st.HardwareControls.GpuPower.CustomTGP || st.HardwareControls.GpuPower.PPABLevel != 1 {
		t.Fatalf("unexpected GPU power state: %+v", st.HardwareControls.GpuPower)
	}

	st, err = srv.dispatchMethod("set-cpu-power", json.RawMessage(`{"pl1Watts":999,"pl2Watts":10}`))
	if err != nil {
		t.Fatal(err)
	}
	if !st.HardwareControls.CpuPower.Applied || st.HardwareControls.CpuPower.PL1Watts != cpuMaxWatts || st.HardwareControls.CpuPower.PL2Watts != cpuMaxWatts {
		t.Fatalf("expected clamped PL1/PL2=%d, got %+v", cpuMaxWatts, st.HardwareControls.CpuPower)
	}

	st, err = srv.dispatchMethod("set-battery-care", json.RawMessage(`{"enabled":true}`))
	if err != nil || !st.HardwareControls.BatteryCare.Enabled {
		t.Fatalf("set-battery-care failed: err=%v state=%+v", err, st.HardwareControls.BatteryCare)
	}

	st, err = srv.dispatchMethod("set-display-overdrive", json.RawMessage(`{"enabled":false}`))
	if err != nil || st.HardwareControls.DisplayOverdrive.Enabled {
		t.Fatalf("set-display-overdrive failed: err=%v state=%+v", err, st.HardwareControls.DisplayOverdrive)
	}
}

func TestOGHCompatibilityModesAndStartupSafety(t *testing.T) {
	dir := t.TempDir()
	hw := newDefaultMockHardware()
	hw.ogh = OGHSnapshot{
		Installed: true,
		Running:   true,
		Services:  []string{"HPOmenCap"},
		Processes: []string{"OmenCommandCenterBackground"},
	}

	var out bytes.Buffer
	srv := NewOmenServer(hw, dir, &out)
	// Simulate manual control earlier persisted before reboot while OGH is running in coexist mode.
	if _, err := srv.dispatchMethod("set-manual-fan", json.RawMessage(`{"cpuRpm":3500,"gpuRpm":3500,"linked":true}`)); err != nil {
		t.Fatal(err)
	}

	// Re-create server reading persisted state with OGH still running: startup must stay bios-auto!
	srv2 := NewOmenServer(hw, dir, &out)
	if srv2.status.ControlMode != "bios-auto" || srv2.status.ControlActive {
		t.Fatalf("expected startup bios-auto when OGH running in coexist mode, got mode=%s active=%v", srv2.status.ControlMode, srv2.status.ControlActive)
	}

	// Switch to manual, then enter observe mode -> must restore BIOS auto and reject mutating RPCs.
	if _, err := srv2.dispatchMethod("set-manual-fan", json.RawMessage(`{"cpuRpm":3200,"gpuRpm":3200,"linked":true}`)); err != nil {
		t.Fatal(err)
	}
	st, err := srv2.dispatchMethod("set-ogh-mode", json.RawMessage(`{"mode":"observe"}`))
	if err != nil {
		t.Fatal(err)
	}
	if st.ControlActive || st.ControlMode != "bios-auto" {
		t.Fatalf("expected BIOS auto restore when switching to observe mode, got %+v", st)
	}
	if _, err := srv2.dispatchMethod("set-gpu-power", json.RawMessage(`{"level":"maximum"}`)); err == nil {
		t.Fatalf("expected write RPC to be rejected in observe mode")
	}

	// Switch back to coexist, activate manual at L35, simulate external override (L12) -> flags overrideDetected.
	if _, err := srv2.dispatchMethod("set-ogh-mode", json.RawMessage(`{"mode":"coexist"}`)); err != nil {
		t.Fatal(err)
	}
	if _, err := srv2.dispatchMethod("set-manual-fan", json.RawMessage(`{"cpuRpm":3500,"gpuRpm":3500,"linked":true}`)); err != nil {
		t.Fatal(err)
	}
	hw.mu.Lock()
	hw.readLevels = [2]byte{12, 12}
	hw.mu.Unlock()

	srv2.mu.Lock()
	srv2.lastFanWriteAt = time.Now().Add(-5 * time.Second)
	srv2.lastTelemetryAt = time.Now().Add(-5 * time.Second)
	srv2.mu.Unlock()
	srv2.stepTick()
	srv2.mu.Lock()
	srv2.lastTelemetryAt = time.Now().Add(-5 * time.Second)
	srv2.mu.Unlock()
	srv2.stepTick()

	if !srv2.status.OGHCompat.OverrideDetected || srv2.status.OGHCompat.OverrideCount == 0 {
		t.Fatalf("expected external OGH override detection after 2 mismatched readbacks, got %+v", srv2.status.OGHCompat)
	}
}

func TestCurveLoweringDelayHysteresis(t *testing.T) {
	curve := FanCurve{
		Points: []CurvePoint{
			{Temperature: 40, RPM: 1200},
			{Temperature: 80, RPM: 5000},
		},
		ResponseTime:              0,
		LoweringDelay:             10,
		HighTemperatureProtection: true,
	}
	var st CurveSmoothingState
	t0 := time.Now()
	high := StepCurveTarget(&st, curve, 80, 1200, 6000, t0)
	if high != 5000 {
		t.Fatalf("expected 5000, got %d", high)
	}
	hold := StepCurveTarget(&st, curve, 45, 1200, 6000, t0.Add(3*time.Second))
	if hold != 5000 {
		t.Fatalf("expected speed hold during loweringDelay, got %d", hold)
	}
	afterDelay := StepCurveTarget(&st, curve, 45, 1200, 6000, t0.Add(14*time.Second))
	if afterDelay >= 5000 {
		t.Fatalf("expected speed reduction after loweringDelay, got %d", afterDelay)
	}
}

func TestJointAcousticNoiseMatchingAndSafetyGuard(t *testing.T) {
	dir := t.TempDir()
	hw := newDefaultMockHardware()
	var out bytes.Buffer
	srv := NewOmenServer(hw, dir, &out)

	// Send cooler telemetry at 2800 RPM (default LUT cooler 2800 -> 12.5 dB)
	payload, _ := json.Marshal(map[string]any{"connected": true, "rpm": 2800, "speedUnit": "rpm"})
	srv.handleHostEvent(sidecarEnvelope{Type: "event", Event: "fan-data", Payload: payload})

	// Set calm curve at 52C and enable curve mode + joint learning with 50% equal weight
	curve := FanCurve{
		Points:                    []CurvePoint{{Temperature: 40, RPM: 1400}, {Temperature: 90, RPM: 5000}},
		ResponseTime:              0,
		LoweringDelay:             0,
		HighTemperatureProtection: true,
	}
	if _, err := srv.dispatchMethod("set-fan-curve", json.RawMessage(`{"target":"cpu","curve":`+mustJSON(curve)+`}`)); err != nil {
		t.Fatal(err)
	}
	if _, err := srv.dispatchMethod("set-fan-curve", json.RawMessage(`{"target":"gpu","curve":`+mustJSON(curve)+`}`)); err != nil {
		t.Fatal(err)
	}
	if _, err := srv.dispatchMethod("set-control-mode", json.RawMessage(`{"mode":"curve"}`)); err != nil {
		t.Fatal(err)
	}

	st50, err := srv.dispatchMethod("set-joint-learning", json.RawMessage(`{"enabled":true,"laptopWeight":50,"maxDeltaRpm":1800,"followCooler":true}`))
	if err != nil {
		t.Fatal(err)
	}
	if !st50.JointStatus.Active || st50.JointStatus.NoiseMatchedRPM <= 1800 {
		t.Fatalf("expected active noise matching above idle curve, got %+v", st50.JointStatus)
	}

	// Lower laptop weight (25%) should pick lower target RPM than higher laptop weight (75%)
	st25, _ := srv.dispatchMethod("set-joint-learning", json.RawMessage(`{"enabled":true,"laptopWeight":25,"maxDeltaRpm":1800,"followCooler":true}`))
	st75, _ := srv.dispatchMethod("set-joint-learning", json.RawMessage(`{"enabled":true,"laptopWeight":75,"maxDeltaRpm":1800,"followCooler":true}`))
	if st25.JointStatus.NoiseMatchedRPM >= st75.JointStatus.NoiseMatchedRPM {
		t.Fatalf("expected weight 25 matched RPM (%d) < weight 75 matched RPM (%d)", st25.JointStatus.NoiseMatchedRPM, st75.JointStatus.NoiseMatchedRPM)
	}

	// Safety guard: at >= 88C, negative joint reduction must clamp to 0
	srv.mu.Lock()
	srv.status.CPUTemp = 89
	_, _, guarded := srv.computeJointTargetsLocked(5000, 5000)
	srv.mu.Unlock()
	if guarded.AppliedDeltaCPU < 0 {
		t.Fatalf("expected thermal safety guard to block negative delta at 89C, got %d", guarded.AppliedDeltaCPU)
	}

	// Probe scan step & restore must preserve prior mode
	stProbe, err := srv.dispatchMethod("probe-scan-step", json.RawMessage(`{"rpm":3600,"restore":false}`))
	if err != nil || stProbe.CPURPM != 3600 {
		t.Fatalf("probe step failed: err=%v cpu=%d", err, stProbe.CPURPM)
	}
	stRestored, err := srv.dispatchMethod("probe-scan-step", json.RawMessage(`{"restore":true}`))
	if err != nil || stRestored.ControlMode != "curve" {
		t.Fatalf("probe restore failed: err=%v mode=%s", err, stRestored.ControlMode)
	}
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
