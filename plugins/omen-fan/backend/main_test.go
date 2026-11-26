package main

import (
	"bytes"
	"encoding/json"
	"strings"
	"sync"
	"testing"
	"time"
)

type mockHardware struct {
	mu      sync.Mutex
	probe   WMIProbeResult
	invokes []struct {
		cmd     uint32
		payload []byte
	}
}

func (m *mockHardware) Probe() WMIProbeResult {
	return m.probe
}

func (m *mockHardware) Invoke(commandType uint32, payload []byte) WMICommandResult {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.invokes = append(m.invokes, struct {
		cmd     uint32
		payload []byte
	}{cmd: commandType, payload: append([]byte(nil), payload...)})
	return WMICommandResult{OK: true, Message: "ok", Data: []byte{28, 25}}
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
	hw := &mockHardware{
		probe: WMIProbeResult{
			Supported:    true,
			SwFanControl: true,
			FanCount:     2,
			CPULevel:     20,
			GPULevel:     18,
			MaxCPULevel:  58,
			MaxGPULevel:  58,
		},
	}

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

	// Verify shutdown emitted BIOS restore command (0x2E [0,0,0,0]).
	foundRestore := false
	for _, call := range hw.invokes {
		if call.cmd == cmdSetFanLevel && len(call.payload) >= 2 && call.payload[0] == 0 && call.payload[1] == 0 {
			foundRestore = true
			break
		}
	}
	if !foundRestore {
		t.Fatalf("expected BIOS auto-restore write (0x2E [0,0,0,0]) on shutdown, got %+v", hw.invokes)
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
	// Temperature drops immediately, should hold before loweringDelay elapses.
	hold := StepCurveTarget(&st, curve, 45, 1200, 6000, t0.Add(3*time.Second))
	if hold != 5000 {
		t.Fatalf("expected speed hold during loweringDelay, got %d", hold)
	}
	afterDelay := StepCurveTarget(&st, curve, 45, 1200, 6000, t0.Add(14*time.Second))
	if afterDelay >= 5000 {
		t.Fatalf("expected speed reduction after loweringDelay, got %d", afterDelay)
	}
}
