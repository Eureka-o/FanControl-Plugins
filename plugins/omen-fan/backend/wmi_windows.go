//go:build windows

package main

/*
#cgo CFLAGS: -Wall -O2
#cgo LDFLAGS: -lole32 -loleaut32 -lwbemuuid -static-libgcc
#include "wmi_windows.h"
*/
import "C"

import (
	"bytes"
	"encoding/json"
	"fmt"
	"runtime"
	"sync"
	"unsafe"
)

type wmiJob struct {
	fn func()
}

var (
	wmiWorkerOnce sync.Once
	wmiJobCh      chan wmiJob
)

func runOnWMIThread(fn func()) {
	wmiWorkerOnce.Do(func() {
		wmiJobCh = make(chan wmiJob)
		go func() {
			runtime.LockOSThread()
			for job := range wmiJobCh {
				job.fn()
			}
		}()
	})
	done := make(chan struct{})
	wmiJobCh <- wmiJob{fn: func() {
		defer close(done)
		fn()
	}}
	<-done
}

func cStr(buf []C.char) string {
	b := make([]byte, len(buf))
	for i, c := range buf {
		b[i] = byte(c)
	}
	if idx := bytes.IndexByte(b, 0); idx >= 0 {
		b = b[:idx]
	}
	return string(b)
}

func cBytes(buf [128]C.uint8_t) []byte {
	out := make([]byte, 128)
	for i := 0; i < 128; i++ {
		out[i] = byte(buf[i])
	}
	return out
}

// ProbeHardware reads OMEN WMI capability and fan telemetry structures cleanly.
func ProbeHardware() WMIProbeResult {
	var res C.omen_wmi_probe_result_t
	runOnWMIThread(func() {
		C.omen_wmi_probe(&res)
	})
	if res.ok == 0 {
		return WMIProbeResult{
			Supported:      false,
			Category:       cStr(res.category[:]),
			Reason:         cStr(res.message[:]),
			BiosReturnCode: uint32(res.bios_return_code),
		}
	}

	design := cBytes(res.design_data)
	fanState := cBytes(res.fan_state)
	fanTypes := cBytes(res.fan_types)
	levels := cBytes(res.current_levels)
	table := cBytes(res.fan_table)

	parsed := parseWMIProbeBuffers(design, fanState, fanTypes, levels, table)
	parsed.Supported = true
	parsed.Category = "ok"
	parsed.Reason = "OMEN WMI 硬件探测成功"
	return parsed
}

// InvokeBIOSCommand executes an OMEN hpqBIOSInt128 command on the COM thread.
func InvokeBIOSCommand(commandType uint32, payload []byte) WMICommandResult {
	var res C.omen_wmi_cmd_result_t
	var ptr *C.uint8_t
	if len(payload) > 0 {
		ptr = (*C.uint8_t)(unsafe.Pointer(&payload[0]))
	}
	runOnWMIThread(func() {
		C.omen_wmi_invoke(C.uint32_t(commandType), ptr, C.uint32_t(len(payload)), &res)
	})
	out := WMICommandResult{
		OK:             res.ok != 0,
		BiosReturnCode: uint32(res.bios_return_code),
		Category:       cStr(res.category[:]),
		Message:        cStr(res.message[:]),
		Data:           cBytes(res.out_data),
	}
	return out
}

func readHostSystemInfo() (model string) {
	// Keep sidecar startup instant; model string can be enriched lazily if needed.
	return ""
}

// ensure encoding/json imported cleanly if needed later
var _ = json.Marshal
var _ = fmt.Sprintf
